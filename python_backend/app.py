
import os
import hmac
import math
import re
from datetime import date

import psycopg2
from psycopg2.extras import RealDictCursor
from flask import Flask, request, jsonify

app = Flask(__name__)

required_tables = ["users", "items", "claims"]


# ---------------- DATABASE ----------------

def get_db_connection():
    database_url = os.environ.get("DATABASE_URL")

    if not database_url:
        raise ValueError("DATABASE_URL is missing")

    return psycopg2.connect(database_url)


# ---------------- API SECURITY ----------------

def verify_api_secret():
    expected_secret = os.environ.get("PYTHON_API_SECRET")
    received_secret = request.headers.get("X-API-Secret", "")

    if not expected_secret:
        return False

    return hmac.compare_digest(expected_secret, received_secret)


# ---------------- TEXT MATCHING ----------------

COLOR_SYNONYMS = {
    "black": ["black", "charcoal", "matte black", "dark", "obsidian", "graphite"],
    "blue": ["blue", "navy", "indigo", "royal blue", "sky blue", "cobalt", "slate blue"],
    "silver": ["silver", "grey", "gray", "metallic", "aluminum", "space gray"],
    "white": ["white", "cream", "ivory", "pearl", "off-white"],
    "red": ["red", "crimson", "maroon", "burgundy"],
    "green": ["green", "olive", "emerald", "mint", "teal"],
    "brown": ["brown", "tan", "leather", "beige", "camel", "khaki"],
    "gold": ["gold", "yellow", "amber", "brass"],
    "purple": ["purple", "violet", "lavender"],
}


def normalize_color_family(raw):
    lower = str(raw or "").strip().lower()

    for family, terms in COLOR_SYNONYMS.items():
        if any(term in lower for term in terms):
            return family

    return lower


def tokenize(value):
    value = str(value or "").lower()
    value = re.sub(r"[^a-z0-9\u0B80-\u0BFF\s]", " ", value)

    ignored_words = {
        "the", "and", "with", "near",
        "from", "lost", "found", "item"
    }

    return [
        word for word in value.split()
        if len(word) >= 2 and word not in ignored_words
    ]


def jaccard_overlap(a_tokens, b_tokens):
    set_a = set(a_tokens)
    set_b = set(b_tokens)

    if not set_a or not set_b:
        return 0

    intersection = len(set_a.intersection(set_b))
    union = len(set_a.union(set_b))

    return intersection / union if union else 0


def parse_event_date(value):
    try:
        return date.fromisoformat(str(value))
    except (ValueError, TypeError):
        return None


# ---------------- WEIGHTED MATCHING ----------------

def compute_weighted_match(lost_item, found_item):
    score = 0
    reasons = []

    # 1. Category - 25 points
    lost_category = str(lost_item.get("category") or "").lower()
    found_category = str(found_item.get("category") or "").lower()

    if lost_category == found_category:
        score += 25
        reasons.append(
            f"Exact category match: {lost_category} (+25%)"
        )

    # 2. Title similarity - 25 points
    title_similarity = jaccard_overlap(
        tokenize(lost_item.get("title")),
        tokenize(found_item.get("title"))
    )

    if title_similarity > 0:
        points = math.floor(title_similarity * 25 + 0.5)

        if points > 0:
            score += points
            percentage = math.floor(title_similarity * 100 + 0.5)
            reasons.append(
                f"Item name similarity ({percentage}% overlap, +{points}%)"
            )

    # 3. Color family - 15 points
    lost_color = normalize_color_family(lost_item.get("color"))
    found_color = normalize_color_family(found_item.get("color"))

    if lost_color and lost_color == found_color:
        score += 15
        reasons.append(
            f"Color match: {lost_item.get('color')} / "
            f"{found_item.get('color')} (+15%)"
        )

    # 4. Brand - 10 points
    lost_brand = str(
        lost_item.get("fingerprint_brand") or lost_item.get("brand") or ""
    ).strip().lower()

    found_brand = str(
        found_item.get("fingerprint_brand") or found_item.get("brand") or ""
    ).strip().lower()

    if lost_brand and found_brand:
        if (
            lost_brand == found_brand
            or lost_brand in found_brand
            or found_brand in lost_brand
        ):
            score += 10
            reasons.append(
                f"Brand match: {lost_brand} / {found_brand} (+10%)"
            )

    # 5. Location - 10 points
    lost_location = str(lost_item.get("location") or "").strip().lower()
    found_location = str(found_item.get("location") or "").strip().lower()

    if lost_location == found_location and lost_location:
        score += 10
        reasons.append(
            f"Exact campus location: {lost_location} (+10%)"
        )
    elif jaccard_overlap(
        tokenize(lost_location),
        tokenize(found_location)
    ) >= 0.34:
        score += 6
        reasons.append(
            f"Nearby campus zone: {lost_location} / "
            f"{found_location} (+6%)"
        )

    # 6. Date proximity - 10 points
    lost_date = parse_event_date(lost_item.get("event_date"))
    found_date = parse_event_date(found_item.get("event_date"))

    if lost_date and found_date:
        difference = (found_date - lost_date).days

        if -1 <= difference <= 5:
            score += 10
            days_apart = max(0, difference)
            reasons.append(
                f"Timeline alignment ({days_apart} days apart, +10%)"
            )
        elif -2 <= difference <= 14:
            score += 5
            reasons.append(
                f"Reasonable date window ({abs(difference)} days apart, +5%)"
            )

    # 7. Description and fingerprint features - 15 points
    lost_features = " ".join([
        str(lost_item.get("description") or ""),
        str(lost_item.get("identifying_features") or ""),
        str(lost_item.get("stickers") or ""),
        str(lost_item.get("patterns") or ""),
        str(lost_item.get("unique_marks") or ""),
    ])

    found_features = " ".join([
        str(found_item.get("description") or ""),
        str(found_item.get("identifying_features") or ""),
        str(found_item.get("stickers") or ""),
        str(found_item.get("patterns") or ""),
        str(found_item.get("unique_marks") or ""),
    ])

    feature_similarity = jaccard_overlap(
        tokenize(lost_features),
        tokenize(found_features)
    )

    if feature_similarity > 0.08:
        points = min(
            15,
            max(3, math.floor(feature_similarity * 30 + 0.5))
        )
        score += points
        reasons.append(
            f"Description & fingerprint marker overlap (+{points}%)"
        )

    return {
        "confidence_score": min(100, score),
        "match_reasons": reasons
    }


# ---------------- ITEM DATA ----------------

ITEM_SELECT = """
    i.id,
    i.report_type,
    i.title,
    i.category,
    i.color,
    i.brand,
    i.location,
    i.event_date,
    i.description,
    i.identifying_features,
    i.status,
    fp.brand AS fingerprint_brand,
    fp.stickers,
    fp.patterns,
    fp.unique_marks
"""


# ---------------- HOME ----------------

@app.route("/")
def home():
    return jsonify({
        "message": "CampusFind Python AI API is running",
        "status": "success"
    })


# ---------------- DATABASE CHECK ----------------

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


# ---------------- AI MATCHING API ----------------

@app.route("/ai/match", methods=["POST"])
def ai_match():

    if not verify_api_secret():
        return jsonify({"message": "Unauthorized"}), 401

    data = request.get_json(silent=True) or {}
    item_id = data.get("item_id")

    try:
        item_id = int(item_id)
        if item_id <= 0:
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({"message": "Valid item_id is required"}), 400

    connection = None

    try:
        connection = get_db_connection()
        cursor = connection.cursor(cursor_factory=RealDictCursor)

        # Fetch the newly reported item and its fingerprint.
        cursor.execute(f"""
            SELECT {ITEM_SELECT}
            FROM items i
            LEFT JOIN item_fingerprints fp ON fp.item_id = i.id
            WHERE i.id = %s
        """, (item_id,))

        current_item = cursor.fetchone()

        if not current_item:
            return jsonify({"message": "Item not found"}), 404

        if current_item["status"] in ("Recovered", "Archived"):
            return jsonify({
                "status": "success",
                "item_id": item_id,
                "matches": []
            })

        if current_item["report_type"] not in ("lost", "found"):
            return jsonify({"message": "Invalid report type"}), 400

        opposite_type = (
            "found" if current_item["report_type"] == "lost"
            else "lost"
        )

        # Fetch opposite reports and their fingerprints.
        cursor.execute(f"""
            SELECT {ITEM_SELECT}
            FROM items i
            LEFT JOIN item_fingerprints fp ON fp.item_id = i.id
            WHERE i.report_type = %s
              AND i.id != %s
              AND i.status NOT IN ('Recovered', 'Archived', 'Rejected')
            ORDER BY i.created_at DESC
            LIMIT 60
        """, (opposite_type, item_id))

        candidates = cursor.fetchall()
        matches = []

        for candidate in candidates:
            if current_item["report_type"] == "lost":
                lost_item = current_item
                found_item = candidate
            else:
                lost_item = candidate
                found_item = current_item

            result = compute_weighted_match(lost_item, found_item)
            score = result["confidence_score"]

            if score >= 45:
                matches.append({
                    "item_id": candidate["id"],
                    "title": candidate["title"],
                    "similarity_score": score,
                    "matched_attributes": result["match_reasons"],
                    "confidence_score": score,
                    "match_reasons": result["match_reasons"]
                })

        matches.sort(
            key=lambda item: item["similarity_score"],
            reverse=True
        )

        cursor.close()

        return jsonify({
            "status": "success",
            "item_id": item_id,
            "matching_method": "weighted_similarity",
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
