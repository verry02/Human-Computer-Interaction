from sqlalchemy import create_engine, Column, Integer, String, Text as SQLText, ForeignKey, DateTime, Boolean, Float, JSON
from datetime import datetime
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship

SQLALCHEMY_DATABASE_URL = "sqlite:///./chess_app.db"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

class Lesson(Base):
    __tablename__ = "lesson"

    id_lesson = Column(Integer, primary_key=True, index=True)
    video = Column(String, nullable=True)
    story_json = Column(JSON, nullable=True)

    levels = relationship("Level", back_populates="lesson")

class Profile(Base):
    __tablename__ = "profile"

    id_profile = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False)
    password = Column(String, nullable=False)
    checkpoint = Column(Integer, default=0)
    nationality = Column(String, nullable=True)
    current_elo = Column(Integer, default=0)
    
    elo_history = relationship("EloHistory", back_populates="profile")
    # Relationships for tournaments
    booked_tournaments = relationship("TournamentBooked", back_populates="profile")
    past_tournaments = relationship("TournamentPast", back_populates="profile")


class EloHistory(Base):
    __tablename__ = "elo_history"

    id_history = Column(Integer, primary_key=True, index=True)
    id_profile = Column(Integer, ForeignKey("profile.id_profile"), nullable=False)
    elo = Column(Integer, nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow)

    profile = relationship("Profile", back_populates="elo_history")

# ==========================================
# NEW TOURNAMENT SYSTEM - Programmed/Fixed Tournaments
# ==========================================

class Tournament(Base):
    """
    Torneo programmato e fisso.
    - id: identificativo unico
    - name: nome del torneo (es. "Dragon Cup")
    - image: link all'immagine nella cartella "assets/tournaments" (es. "dragon_cup.png")
    - start_date: data e ora di inizio
    - n_players: numero massimo di giocatori (potenza di 2: 2, 4, 8, 16, 32, 64, 128)
    - elo_min: elo minimo richiesto per partecipare
    - type: tipo di torneo ("standard", "rapid", "blitz", "bullet")
    - status: stato del torneo ("prenotabile", "attivo", "concluso")
    """
    __tablename__ = "tournament"
    
    id_tournament = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    image = Column(String, nullable=True)  # e.g. "dragon_cup.png"
    start_date = Column(DateTime, nullable=False)
    n_players = Column(Integer, default=8)  # Must be power of 2
    elo_min = Column(Integer, default=0)  # Minimum ELO required
    type = Column(String, default="5")  # "5", "10", "15"
    status = Column(String, default="prenotabile")  # "prenotabile", "attivo", "concluso"
    
    # Relationships
    booked_players = relationship("TournamentBooked", back_populates="tournament", cascade="all, delete-orphan")
    past_results = relationship("TournamentPast", back_populates="tournament", cascade="all, delete-orphan")


class TournamentBooked(Base):
    """
    Torneo prenotato - Un giocatore si è iscritto a un torneo futuro.
    """
    __tablename__ = "tournament_booked"
    
    id = Column(Integer, primary_key=True, index=True)
    id_tournament = Column(Integer, ForeignKey("tournament.id_tournament"), nullable=False)
    id_profile = Column(Integer, ForeignKey("profile.id_profile"), nullable=False)
    
    tournament = relationship("Tournament", back_populates="booked_players")
    profile = relationship("Profile", back_populates="booked_tournaments")


class TournamentPast(Base):
    """
    Torneo passato - Risultato di un giocatore in un torneo concluso.
    - position: potenza di 2 che indica il piazzamento
      - 0 = 2^0 = 1 = vincitore (top 1)
      - 1 = 2^1 = 2 = finalista (top 2)
      - 2 = 2^2 = 4 = semifinalista (top 4)
      - 3 = 2^3 = 8 = quarti (top 8)
      - etc.
    """
    __tablename__ = "tournament_past"
    
    id = Column(Integer, primary_key=True, index=True)
    id_tournament = Column(Integer, ForeignKey("tournament.id_tournament"), nullable=False)
    id_profile = Column(Integer, ForeignKey("profile.id_profile"), nullable=False)
    position = Column(Integer, nullable=False)  # Power of 2: 0=winner, 1=top2, 2=top4, etc.
    
    tournament = relationship("Tournament", back_populates="past_results")
    profile = relationship("Profile", back_populates="past_tournaments")


class Boss(Base):
    __tablename__ = "boss"
    id_boss = Column(Integer, primary_key=True, index=True)
    # name and description moved to Level
    fen = Column(String, nullable=False)
    pgn = Column(SQLText, nullable=False)
    
    levels = relationship("Level", back_populates="boss")

class Level(Base):
    __tablename__ = "level"
    id_level = Column(Integer, primary_key=True, index=True)
    number = Column(Integer, unique=True, nullable=False)
    type = Column(String, nullable=False) # 'LESSON' or 'BOSS'
    
    # Common fields moved here
    name = Column(String, nullable=True) # nullable=True for migration safety, but logic should enforce it
    description = Column(SQLText, nullable=True)
    image = Column(String, nullable=True) # path to image

    id_lesson = Column(Integer, ForeignKey("lesson.id_lesson"), nullable=True)
    id_boss = Column(Integer, ForeignKey("boss.id_boss"), nullable=True)
    
    lesson = relationship("Lesson", back_populates="levels")
    boss = relationship("Boss", back_populates="levels")

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
