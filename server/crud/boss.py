from sqlalchemy.orm import Session
from database import Boss

def get_boss(db: Session, boss_id: int):
    return db.query(Boss).filter(Boss.id_boss == boss_id).first()

def create_boss(db: Session, fen: str, pgn: str):
    db_boss = Boss(fen=fen, pgn=pgn)
    db.add(db_boss)
    db.commit()
    db.refresh(db_boss)
    return db_boss

def update_boss(db: Session, boss_id: int, fen: str = None, pgn: str = None):
    db_boss = get_boss(db, boss_id)
    if db_boss:
        if fen is not None:
            db_boss.fen = fen
        if pgn is not None:
            db_boss.pgn = pgn
        db.commit()
        db.refresh(db_boss)
    return db_boss

def delete_boss(db: Session, boss_id: int):
    db_boss = get_boss(db, boss_id)
    if db_boss:
        db.delete(db_boss)
        db.commit()
        return True
    return False
