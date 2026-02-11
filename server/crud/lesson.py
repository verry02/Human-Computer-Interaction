from sqlalchemy.orm import Session
from database import Lesson
from typing import Optional

# Pydantic models for validation (optional but good for API)
# Since the user asked for "crud file", I'll stick to functions that take args or dicts, 
# or I can just use SQLAlchemy objects directly. 
# Standard pattern:
# def get_lesson(db: Session, lesson_id: int): ...
# def create_lesson(db: Session, lesson: LessonCreate): ...

def get_lesson(db: Session, lesson_id: int):
    return db.query(Lesson).filter(Lesson.id_lesson == lesson_id).first()

def get_lessons(db: Session, skip: int = 0, limit: int = 100):
    return db.query(Lesson).offset(skip).limit(limit).all()

def create_lesson(db: Session, video: str = None, story_json: str = None):
    db_lesson = Lesson(video=video, story_json=story_json)
    db.add(db_lesson)
    db.commit()
    db.refresh(db_lesson)
    return db_lesson

def update_lesson(db: Session, lesson_id: int, video: str = None, story_json: str = None):
    db_obj = get_lesson(db, lesson_id)
    if db_obj:
        if video is not None:
            db_obj.video = video
        if story_json is not None:
            db_obj.story_json = story_json
        db.commit()
        db.refresh(db_obj)
    return db_obj

def delete_lesson(db: Session, lesson_id: int):
    db_obj = get_lesson(db, lesson_id)
    if db_obj:
        db.delete(db_obj)
        db.commit()
        return True
    return False
