from flask import Blueprint, jsonify, request
from database import SessionLocal
from crud import lesson as crud_lesson

lesson_bp = Blueprint('lesson_bp', __name__, url_prefix='/lesson')

def get_db_session():
    return SessionLocal()

@lesson_bp.route('/', methods=['GET'])
def read_lessons():
    db = get_db_session()
    try:
        lessons = crud_lesson.get_lessons(db)
        return jsonify([
            {"id_lesson": l.id_lesson, "video": l.video} 
            for l in lessons
        ])
    finally:
        db.close()

@lesson_bp.route('/<int:lesson_id>', methods=['GET'])
def read_lesson(lesson_id):
    db = get_db_session()
    try:
        lesson = crud_lesson.get_lesson(db, lesson_id)
        if lesson is None:
            return jsonify({"error": "Lesson not found"}), 404
        
        # Try to get name from associated level if exists
        name = f"Lesson {lesson.id_lesson}"
        if lesson.levels:
            name = lesson.levels[0].name
            
        return jsonify({"id_lesson": lesson.id_lesson, "name": name, "video": lesson.video})
    finally:
        db.close()

@lesson_bp.route('/', methods=['POST'])
def create_lesson():
    db = get_db_session()
    try:
        data = request.json
        # Name is not on lesson anymore, it's on level.
        # Ideally we create level -> lesson.
        
        lesson = crud_lesson.create_lesson(db, video=data.get('video'))
        return jsonify({"id_lesson": lesson.id_lesson, "video": lesson.video}), 201
    finally:
        db.close()

@lesson_bp.route('/<int:lesson_id>', methods=['PUT'])
def update_lesson(lesson_id):
    db = get_db_session()
    try:
        data = request.json
        lesson = crud_lesson.update_lesson(db, lesson_id, video=data.get('video'))
        if lesson is None:
            return jsonify({"error": "Lesson not found"}), 404
        return jsonify({"id_lesson": lesson.id_lesson, "video": lesson.video})
    finally:
        db.close()

@lesson_bp.route('/<int:lesson_id>', methods=['DELETE'])
def delete_lesson(lesson_id):
    db = get_db_session()
    try:
        success = crud_lesson.delete_lesson(db, lesson_id)
        if not success:
            return jsonify({"error": "Lesson not found"}), 404
        return jsonify({"message": "Lesson deleted"})
    finally:
        db.close()
