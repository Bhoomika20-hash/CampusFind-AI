
import os
import random
import string
import psycopg2
from psycopg2.extras import RealDictCursor
from flask import Flask, request, jsonify
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)

# --- LISTS (Roles, Statuses, Color Families) ---
ROLES_LIST = ["student", "staff", "admin"]
REPORT_TYPES_LIST = ["lost", "found"]
BLUE_FAMILY_LIST = ["blue", "navy", "royal blue", "sky blue", "dark blue"]
BLACK_FAMILY_LIST = ["black", "charcoal", "jet black", "dark grey"]


# --- FUNCTION: PostgreSQL Connection ---
def get_db():
    db_url = os.getenv("DATABASE_URL")
    if db_url:
        return psycopg2.connect(db_url, cursor_factory=RealDictCursor)
    return psycopg2.connect(
        host=os.getenv("SQL_HOST", "localhost"),
        port=int(os.getenv("SQL_PORT", "5432")),
        user=os.getenv("SQL_USER", "postgres"),
        password=os.getenv("SQL_PASSWORD", ""),
        dbname=os.getenv("SQL_DB_NAME", "campusfind"),
        cursor_factory=RealDictCursor,
    )


# --- FUNCTION: Color Normalization & Handover Code ---
def normalize_color(color_value):
    text = (color_value or "").strip().lower()
    if text in BLUE_FAMILY_LIST:
        return "blue"
    elif text in BLACK_FAMILY_LIST:
        return "black"
    else:
        return text


def generate_handover_code(length=6):
    pool = list(string.ascii_uppercase + string.digits)
    code_chars = []
    for _ in range(length):
        code_chars.append(random.choice(pool))
    return "".join(code_chars)


# --- FUNCTION: Users Table (Register & Login) ---

def register_user(data):
    full_name = str(data.get("full_name") or data.get("fullName") or "").strip()
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")

    if not full_name or not email or not password:
        return {"error": "Full name, email and password are required."}, 400

    if "@" not in email or "." not in email:
        return {"error": "Invalid email address."}, 400

    if len(password) < 8:
        return {"error": "Password must be at least 8 characters."}, 400

    if len(password) > 128:
        return {"error": "Password is too long."}, 400

    # Public registration must always create student accounts.
    role = "student"

    password_hash = generate_password_hash(password)

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id FROM users WHERE LOWER(email) = %s",
                (email,),
            )

            if cur.fetchone():
                return {"error": "An account with this email already exists."}, 409

            cur.execute(
                """
                INSERT INTO users
                    (full_name, email, password_hash, role, recovery_points)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id, full_name, email, role, recovery_points
                """,
                (full_name, email, password_hash, role, 15),
            )

            user = cur.fetchone()
            conn.commit()

            return {
                "token": f"campusfind-token-{user['id']}",
                "user": user
            }, 201

    except Exception:
        conn.rollback()
        raise

    finally:
        conn.close()


def login_user(data):
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")

    if not email or not password:
        return {"error": "Email and password are required."}, 400

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, full_name, email, role,
                       recovery_points, password_hash
                FROM users
                WHERE LOWER(email) = %s
                """,
                (email,),
            )

            user = cur.fetchone()

            if not user:
                return {"error": "Invalid email or password."}, 401

            stored_hash = user["password_hash"]

            if not stored_hash:
                return {
                    "error": "Password setup is required for this account."
                }, 403

            if not check_password_hash(stored_hash, password):
                return {"error": "Invalid email or password."}, 401

            # Never send password_hash to the frontend.
            safe_user = {
                "id": user["id"],
                "full_name": user["full_name"],
                "email": user["email"],
                "role": user["role"],
                "recovery_points": user["recovery_points"],
            }

            return {
                "token": f"campusfind-token-{user['id']}",
                "user": safe_user
            }, 200

    finally:
        conn.close()

  



        


# --- FUNCTION: Items Table (Create, List & Match) ---
def find_matches_for_item(item_record):
    if item_record["report_type"] == "lost":
        opposite_type = "found"
    else:
        opposite_type = "lost"

    matched_items = []
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, reporter_id, report_type, title, category, color, location, status
                FROM items
                WHERE report_type = %s AND status != 'Recovered'
                """,
                (opposite_type,),
            )
            candidates = cur.fetchall()

        target_words = str(item_record.get("title") or "").lower().split()
        target_color = normalize_color(item_record.get("color"))
        target_loc = str(item_record.get("location") or "").strip().lower()

        for row in candidates:
            score = 0
            reasons = []

            if str(row.get("category") or "").strip().lower() == str(item_record.get("category") or "").strip().lower():
                score += 30
                reasons.append("Same category")

            cand_words = str(row.get("title") or "").lower().split()
            common_words = [w for w in target_words if w in cand_words]
            if len(common_words) > 0:
                score += 30
                reasons.append("Matching title words")

            if normalize_color(row.get("color")) == target_color and target_color:
                score += 20
                reasons.append("Matching color")

            if str(row.get("location") or "").strip().lower() == target_loc and target_loc:
                score += 20
                reasons.append("Same location")

            if score >= 50:
                matched_items.append({
                    "id": row["id"],
                    "title": row["title"],
                    "category": row["category"],
                    "color": row["color"],
                    "location": row["location"],
                    "confidence_score": score,
                    "match_reasons": reasons,
                })

        return matched_items
    finally:
        conn.close()


def create_item_record(data):
    reporter_id = data.get("reporter_id") or data.get("user_id") or data.get("userId")
    report_type = str(data.get("report_type") or data.get("reportType") or "").strip().lower()
    title = str(data.get("title") or "").strip()
    category = str(data.get("category") or "").strip()
    color = str(data.get("color") or "").strip()
    location = str(data.get("location") or "").strip()
    event_date = str(data.get("event_date") or data.get("eventDate") or "2026-12-14").strip()
    description = str(data.get("description") or title).strip()

    if report_type not in REPORT_TYPES_LIST:
        return {"error": "report_type must be 'lost' or 'found'."}, 400
    elif not title or not category or not color or not location:
        return {"error": "title, category, color, and location are required."}, 400

    if report_type == "found":
        bonus_points = 25
    else:
        bonus_points = 10

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM users WHERE id = %s", (reporter_id,))
            if not cur.fetchone():
                return {"error": "Reporter user not found."}, 404

            cur.execute(
                """
                INSERT INTO items (
                    reporter_id, report_type, title, category, color,
                    location, event_date, description, status
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'Reported')
                RETURNING id, reporter_id, report_type, title, category, color, location, event_date, description, status
                """,
                (reporter_id, report_type, title, category, color, location, event_date, description),
            )
            created = cur.fetchone()

            cur.execute(
                "UPDATE users SET recovery_points = recovery_points + %s WHERE id = %s",
                (bonus_points, reporter_id),
            )
            conn.commit()

        matches = find_matches_for_item(created)
        return {"item": created, "matches": matches}, 201
    finally:
        conn.close()


def list_items_record(item_type=None):
    items_list = []
    conn = get_db()
    try:
        with conn.cursor() as cur:
            if item_type in REPORT_TYPES_LIST:
                cur.execute(
                    """
                    SELECT id, reporter_id, report_type, title, category, color, location, event_date, description, status
                    FROM items
                    WHERE report_type = %s
                    ORDER BY id DESC
                    """,
                    (item_type,),
                )
            else:
                cur.execute(
                    """
                    SELECT id, reporter_id, report_type, title, category, color, location, event_date, description, status
                    FROM items
                    ORDER BY id DESC
                    """
                )
            for row in cur.fetchall():
                items_list.append(dict(row))
        return items_list
    finally:
        conn.close()


# --- FUNCTION: Claims Table (Create, Verify, Handover & List) ---
def create_claim_record(data):
    item_id = data.get("item_id") or data.get("itemId")
    claimant_id = data.get("claimant_id") or data.get("claimantId")
    proof = str(data.get("ownership_proof") or data.get("proof") or "").strip()

    if not item_id or not claimant_id or len(proof) < 5:
        return {"error": "item_id, claimant_id, and ownership_proof (min 5 chars) are required."}, 400

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id, status FROM items WHERE id = %s", (item_id,))
            item = cur.fetchone()
            if not item:
                return {"error": "Item not found."}, 404
            elif item["status"] == "Recovered":
                return {"error": "Item is already recovered."}, 400

            cur.execute(
                """
                INSERT INTO claims (item_id, claimant_id, ownership_proof, status)
                VALUES (%s, %s, %s, 'Verification Pending')
                RETURNING id, item_id, claimant_id, ownership_proof, status, handover_code_preview
                """,
                (item_id, claimant_id, proof),
            )
            claim = cur.fetchone()

            cur.execute("UPDATE items SET status = 'Claim Pending' WHERE id = %s", (item_id,))
            conn.commit()
            return {"claim": claim}, 201
    finally:
        conn.close()


def verify_claim_record(claim_id, data):
    role = str(data.get("role") or "staff").strip().lower()
    decision = str(data.get("decision") or "approve").strip().lower()

    if role not in ["staff", "admin"]:
        return {"error": "Only staff or admin can verify claims."}, 403

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id, item_id, status FROM claims WHERE id = %s", (claim_id,))
            claim = cur.fetchone()
            if not claim:
                return {"error": "Claim not found."}, 404

            if decision == "approve":
                code = generate_handover_code(6)
                cur.execute(
                    """
                    UPDATE claims
                    SET status = 'Handover Pending', handover_code_preview = %s
                    WHERE id = %s
                    RETURNING id, item_id, claimant_id, status, handover_code_preview
                    """,
                    (code, claim_id),
                )
                updated = cur.fetchone()
                cur.execute("UPDATE items SET status = 'Handover Pending' WHERE id = %s", (claim["item_id"],))
            elif decision == "reject":
                cur.execute(
                    """
                    UPDATE claims
                    SET status = 'Rejected'
                    WHERE id = %s
                    RETURNING id, item_id, claimant_id, status, handover_code_preview
                    """,
                    (claim_id,),
                )
                updated = cur.fetchone()
                cur.execute("UPDATE items SET status = 'Reported' WHERE id = %s", (claim["item_id"],))
            else:
                return {"error": "decision must be 'approve' or 'reject'."}, 400

            conn.commit()
            return {"claim": updated}, 200
    finally:
        conn.close()


def confirm_handover_record(claim_id, data):
    side = str(data.get("side") or "").strip().lower()
    code = str(data.get("code") or data.get("handover_code") or "").strip().upper()

    if side not in ["owner", "staff"]:
        return {"error": "side must be 'owner' or 'staff'."}, 400

    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, item_id, claimant_id, status, handover_code_preview
                FROM claims WHERE id = %s
                """,
                (claim_id,),
            )
            claim = cur.fetchone()
            if not claim:
                return {"error": "Claim not found."}, 404
            elif claim["status"] != "Handover Pending":
                return {"error": "Claim must be in Handover Pending status."}, 400
            elif code != (claim["handover_code_preview"] or "").upper():
                return {"error": "Invalid handover code."}, 400

            cur.execute("UPDATE claims SET status = 'Recovered' WHERE id = %s", (claim_id,))
            cur.execute("UPDATE items SET status = 'Recovered' WHERE id = %s", (claim["item_id"],))
            cur.execute(
                "UPDATE users SET recovery_points = recovery_points + 20 WHERE id = %s",
                (claim["claimant_id"],),
            )
            conn.commit()
            return {"completed": True, "status": "Recovered"}, 200
    finally:
        conn.close()


def list_claims_record():
    claims_list = []
    conn = get_db()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, item_id, claimant_id, ownership_proof, status, handover_code_preview
                FROM claims
                ORDER BY id DESC
                """
            )
            for row in cur.fetchall():
                claims_list.append(dict(row))
        return claims_list
    finally:
        conn.close()


# --- API ROUTES ---
@app.get("/")
@app.get("/api/health")
def health_check():
    return jsonify({"status": "ok", "backend": "python", "database": "postgresql"}), 200


@app.post("/api/auth/register")
def register_route():
    body, code = register_user(request.get_json(silent=True) or {})
    return jsonify(body), code


@app.post("/api/auth/login")
def login_route():
    body, code = login_user(request.get_json(silent=True) or {})
    return jsonify(body), code


@app.get("/api/items")
def items_list_route():
    item_type = request.args.get("type") or request.args.get("report_type")
    return jsonify({"items": list_items_record(item_type)}), 200


@app.post("/api/items")
def items_create_route():
    body, code = create_item_record(request.get_json(silent=True) or {})
    return jsonify(body), code


@app.get("/api/claims")
def claims_list_route():
    return jsonify({"claims": list_claims_record()}), 200


@app.post("/api/claims")
def claims_create_route():
    body, code = create_claim_record(request.get_json(silent=True) or {})
    return jsonify(body), code


@app.patch("/api/claims/<int:claim_id>/verify")
@app.post("/api/claims/<int:claim_id>/verify")
def claims_verify_route(claim_id):
    body, code = verify_claim_record(claim_id, request.get_json(silent=True) or {})
    return jsonify(body), code


@app.post("/api/claims/<int:claim_id>/handover/confirm")
def claims_handover_route(claim_id):
    body, code = confirm_handover_record(claim_id, request.get_json(silent=True) or {})
    return jsonify(body), code


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=True)
