from flask import Blueprint, jsonify, request
from database import SessionLocal
from crud import level as crud_level

level_bp = Blueprint('level_bp', __name__, url_prefix='/level')

def get_db_session():
    return SessionLocal()

@level_bp.route('/', methods=['GET'])
def read_levels():
    db = get_db_session()
    try:
        levels = crud_level.get_levels(db)
        results = []
        for l in levels:
            item = {
                "id_level": l.id_level,
                "number": l.number,
                "type": l.type,
                "name": l.name,
                "description": l.description,
                "image": l.image
            }
            if l.type == 'LESSON' and l.lesson:
                item['data'] = {
                    "id": l.lesson.id_lesson,
                    "video": l.lesson.video,
                    "story_json": l.lesson.story_json
                }
            elif l.type == 'BOSS' and l.boss:
                item['data'] = {
                    "id": l.boss.id_boss,
                    "fen": l.boss.fen,
                    "pgn": l.boss.pgn
                }
            results.append(item)
        return jsonify(results)
    finally:
        db.close()

@level_bp.route('/<int:level_id>', methods=['GET'])
def read_level(level_id):
    db = get_db_session()
    try:
        l = crud_level.get_level(db, level_id)
        if not l:
            return jsonify({"error": "Level not found"}), 404
            
        item = {
            "id_level": l.id_level,
            "number": l.number,
            "type": l.type,
            "name": l.name,
            "description": l.description,
            "image": l.image,
            "data": {}
        }
        if l.type == 'LESSON' and l.lesson:
            item['data'] = {
                "id": l.lesson.id_lesson,
                "video": l.lesson.video,
                "story_json": l.lesson.story_json
            }
        elif l.type == 'BOSS' and l.boss:
            item['data'] = {
                "id": l.boss.id_boss,
                "fen": l.boss.fen,
                "pgn": l.boss.pgn
            }
        return jsonify(item)
    finally:
        db.close()

@level_bp.route('/', methods=['POST'])
def create_level():
    db = get_db_session()
    try:
        data = request.json
        if not data or 'type' not in data or 'data' not in data:
            return jsonify({"error": "Invalid payload"}), 400
        
        try:
            level = crud_level.create_level(db, level_type=data['type'], data=data['data'])
            return jsonify({"message": "Level created", "id_level": level.id_level}), 201
        except Exception as e:
            return jsonify({"error": str(e)}), 400
    finally:
        db.close()

@level_bp.route('/<int:level_id>', methods=['DELETE'])
def delete_level(level_id):
    db = get_db_session()
    try:
        success = crud_level.delete_level(db, level_id)
        if not success:
            return jsonify({"error": "Level not found"}), 404
        return jsonify({"message": "Level deleted"})
    finally:
        db.close()

@level_bp.route('/<int:level_id>', methods=['PUT'])
def update_level(level_id):
    db = get_db_session()
    try:
        data = request.json
        if not data or 'data' not in data:
            return jsonify({"error": "Invalid payload, 'data' field required"}), 400
            
        level = crud_level.update_level(db, level_id, data['data'])
        if not level:
            return jsonify({"error": "Level not found"}), 404
            
        return jsonify({"message": "Level updated"})
    except Exception as e:
        return jsonify({"error": str(e)}), 400
    finally:
        db.close()
