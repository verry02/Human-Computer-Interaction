from sqlalchemy.orm import Session
from database import Level, Lesson, Boss
from crud import lesson as crud_lesson
from crud import boss as crud_boss

def get_levels(db: Session):
    # Eager load relationships if needed, but simple join/query works fine
    return db.query(Level).order_by(Level.number).all()

def get_level(db: Session, level_id: int):
    return db.query(Level).filter(Level.id_level == level_id).first()

def get_next_level_number(db: Session):
    last_level = db.query(Level).order_by(Level.number.desc()).first()
    if last_level:
        return last_level.number + 1
    return 1

def create_level(db: Session, level_type: str, data: dict):
    # 1. Create the underlying Content (Lesson or Boss)
    created_id_lesson = None
    created_id_boss = None

    if level_type == 'LESSON':
        # Expects data to contain lesson fields
        lesson = crud_lesson.create_lesson(
            db, 
            video=data.get('video'),
            story_json=data.get('story_json')
        )
        created_id_lesson = lesson.id_lesson
    elif level_type == 'BOSS':
        boss = crud_boss.create_boss(
            db, 
            fen=data['fen'], 
            pgn=data['pgn']
        )
        created_id_boss = boss.id_boss
    else:
        raise ValueError("Invalid level type")

    # 2. Assign Number
    number = get_next_level_number(db)

    # 3. Create Level Entry with common fields
    db_level = Level(
        number=number,
        type=level_type,
        name=data.get('name'),
        description=data.get('description'),
        image=data.get('image'),
        id_lesson=created_id_lesson,
        id_boss=created_id_boss
    )
    db.add(db_level)
    db.commit()
    db.refresh(db_level)
    return db_level

def update_level(db: Session, level_id: int, data: dict):
    level = get_level(db, level_id)
    if not level:
        return None
    
    # Update common fields on Level
    if 'name' in data:
        level.name = data['name']
    if 'description' in data:
        level.description = data['description']
    if 'image' in data:
        level.image = data['image']
    
    # We only update the underlying content (Lesson/Boss)
    # Changing type is not supported easily, sticking to content update
    
    if level.type == 'LESSON' and level.id_lesson:
        crud_lesson.update_lesson(
            db, 
            lesson_id=level.id_lesson, 
            video=data.get('video'),
            story_json=data.get('story_json')
        )
    elif level.type == 'BOSS' and level.id_boss:
        crud_boss.update_boss(
            db,
            boss_id=level.id_boss,
            fen=data.get('fen'),
            pgn=data.get('pgn')
        )
    
    db.commit()
    db.refresh(level) # Refresh level to show updates
    return level

def delete_level(db: Session, level_id: int):
    level = get_level(db, level_id)
    if not level:
        return False
    
    # Optional: Delete the underlying content (Lesson/Boss) when deleting the level?
    # Usually yes, if it's strictly hierarchical.
    # Level is the parent in the "Map", but the implementation points to them.
    
    # Store IDs before deleting level
    id_lesson = level.id_lesson
    id_boss = level.id_boss
    
    # Delete Level wrapper first
    db.delete(level)
    db.commit()
    
    # Delete underlying content
    if id_lesson:
        crud_lesson.delete_lesson(db, id_lesson)
    if id_boss:
        crud_boss.delete_boss(db, id_boss)
        
    return True
