
import os
import hmac
import psycopg2
from flask import Flask, request, jsonify

app = Flask(__name__)

required_tables = ["users", "items", "claims"]


def get_db_connection():
    database_url = os.environ.get("DATABASE_URL")

    if not database_url:
        raise ValueError("DATABASE_URL is missing")

    return psycopg2.connect(database_url)


def verify_api_secret():
    expected_secret = os.environ.get("PYTHON_API_SECRET")
    received_secret = request.headers.get("X-API-Secret", "")

    if not expected_secret:
        return False

    return hmac.compare_digest(expected_secret, received_secret)


def calculate_similarity(item1, item2):
    fields = [
        "category",
        "color",
        "brand",
        "location",
        "title"
    ]

    matched = []

    for field in fields:
        value1 = str(item1.get(field) or "").strip().lower()
        value2 = str(item2.get(field) or "").strip().lower()

        if value1 and value2 and value1 == value2:
            matched.append(field)

    score = round((len(matched) / len(fields)) * 100)

    return score, matched


@app.route("/")
def home():
    return jsonify({
        "message": "CampusFind Python AI API is running",
        "status": "success"
    })


@app.route("/db-check")
def check_database():
    connection = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT table_name
            FROM information_schema.tables
            WHERE table_schema = 'public'
            AND table_name = ANY(%s)
        """, (required_tables,))

        existing_tables = [row[0] for row in cursor.fetchall()]
        missing_tables = [
            table for table in required_tables
            if table not in existing_tables
        ]

        cursor.close()

        return jsonify({
            "status": "success" if not missing_tables else "incomplete",
            "tables": existing_tables,
            "missing_tables": missing_tables
        })

    except Exception as error:
        print("Database check error:", error)
        return jsonify({"status": "error"}), 500

    finally:
        if connection:
            connection.close()


@app.route("/ai/match", methods=["POST"])
def ai_match():

    if not verify_api_secret():
        return jsonify({"message": "Unauthorized"}), 401

    data = request.get_json(silent=True) or {}
    item_id = data.get("item_id")

    if not item_id:
        return jsonify({"message": "item_id is required"}), 400

    connection = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor()

        cursor.execute("""
            SELECT id, report_type, title, category, color,
                   brand, location, description
            FROM items
            WHERE id = %s
        """, (item_id,))

        row = cursor.fetchone()

        if not row:
            return jsonify({"message": "Item not found"}), 404

        current_item = {
            "id": row[0],
            "report_type": row[1],
            "title": row[2],
            "category": row[3],
            "color": row[4],
            "brand": row[5],
            "location": row[6],
            "description": row[7]
        }

        opposite_type = (
            "found" if current_item["report_type"] == "lost"
            else "lost"
        )

        cursor.execute("""
            SELECT id, report_type, title, category, color,
                   brand, location, description
            FROM items
            WHERE report_type = %s
              AND id != %s
              AND status = 'Reported'
        """, (opposite_type, item_id))

        candidates = cursor.fetchall()
        matches = []

        for candidate in candidates:
            candidate_item = {
                "id": candidate[0],
                "report_type": candidate[1],
                "title": candidate[2],
                "category": candidate[3],
                "color": candidate[4],
                "brand": candidate[5],
                "location": candidate[6],
                "description": candidate[7]
            }

            score, reasons = calculate_similarity(
                current_item, candidate_item
            )

            if score >= 40:
                matches.append({
                    "item_id": candidate_item["id"],
                    "title": candidate_item["title"],
                    "similarity_score": score,
                    "matched_attributes": reasons
                })

        matches.sort(
            key=lambda item: item["similarity_score"],
            reverse=True
        )

        cursor.close()

        return jsonify({
            "status": "success",
            "item_id": item_id,
            "matches": matches
        })

    except Exception as error:
        print("AI matching error:", error)
        return jsonify({"message": "Matching failed"}), 500

    finally:
        if connection:
            connection.close()


if __name__ == "__main__":
    app.run(debug=False)
