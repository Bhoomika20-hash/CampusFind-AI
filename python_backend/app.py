


import os
import psycopg2
from flask import Flask, request, jsonify

app = Flask(__name__)

required_tables = ["users", "items", "claims"]


# Function to connect to PostgreSQL
def get_db_connection():
    database_url = os.environ.get("DATABASE_URL")

    if not database_url:
        raise ValueError("DATABASE_URL is missing")

    return psycopg2.connect(database_url)


# Function to insert an item
def add_item(data):
    connection = get_db_connection()

    try:
        cursor = connection.cursor()

        # Find registered user
        cursor.execute(
            "SELECT id FROM users WHERE uid = %s",
            (data["uid"],)
        )

        user = cursor.fetchone()

        if not user:
            return None

        reporter_id = user[0]

        cursor.execute("""
            INSERT INTO items (
                reporter_id,
                report_type,
                title,
                category,
                color,
                brand,
                location,
                event_date,
                description,
                identifying_features,
                language
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id
        """, (
            reporter_id,
            data["report_type"],
            data["title"],
            data["category"],
            data["color"],
            data.get("brand", ""),
            data["location"],
            data["event_date"],
            data["description"],
            data.get("identifying_features", ""),
            data.get("language", "en")
        ))

        item_id = cursor.fetchone()[0]
        connection.commit()

        return item_id

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


@app.route("/")
def home():
    return jsonify({
        "message": "CampusFind Python API is running"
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

    except Exception:
        return jsonify({"status": "error"}), 500

    finally:
        if connection:
            connection.close()


# Create item API
@app.route("/items", methods=["POST"])
def create_item():
    data = request.get_json(silent=True) or {}

    required_fields = [
        "uid", "report_type", "title", "category",
        "color", "location", "event_date", "description"
    ]

    # Conditional statement
    if any(not data.get(field) for field in required_fields):
        return jsonify({
            "message": "Please provide all required details"
        }), 400

    if data["report_type"] not in ["lost", "found"]:
        return jsonify({
            "message": "Report type must be lost or found"
        }), 400

    try:
        item_id = add_item(data)

        if item_id is None:
            return jsonify({
                "message": "Registered user not found"
            }), 404

        return jsonify({
            "message": "Item saved successfully",
            "item_id": item_id
        }), 201

    except Exception as error:
        print("Item insertion error:", error)
        return jsonify({
            "message": "Unable to save item"
        }), 500


if __name__ == "__main__":
    app.run(debug=True)
