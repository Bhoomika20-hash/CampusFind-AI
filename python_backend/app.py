
from flask import Flask, request, jsonify

app = Flask(__name__)

items = []

# Function
def add_item(title, category):
    item = {
        "title": title,
        "category": category
    }
    items.append(item)
    return item

# Conditional statements and Lists
@app.route("/items", methods=["POST"])
def create_item():
    data = request.json

    title = data.get("title")
    category = data.get("category")

    if not title or not category:
        return jsonify({"message": "Details required"}), 400
    else:
        new_item = add_item(title, category)
        return jsonify(new_item), 201

if __name__ == "__main__":
    app.run(debug=True)
