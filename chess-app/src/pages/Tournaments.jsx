import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getUpcomingTournaments, getMyTournaments, getPastTournaments, joinTournament, leaveTournament, seedTournaments } from '../services/api';
import { Users, Clock, Trophy, Info, Sword, Medal } from 'phosphor-react';
import TournamentCard from '../components/TournamentCard';
import InfoModal from '../components/InfoModal';
import BottomNav from '../components/BottomNav';
import './Tournaments.css';

export default function Tournaments() {
    const [upcoming, setUpcoming] = useState([]);
    const [mine, setMine] = useState([]);
    const [past, setPast] = useState([]);
    const [viewAll, setViewAll] = useState({ upcoming: false, mine: false, past: false });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showInfo, setShowInfo] = useState(false);
    const [modal, setModal] = useState({ show: false, type: 'alert', title: '', msg: '', onConfirm: null });

    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem('user'));

    useEffect(() => {
        loadData();
        const interval = setInterval(() => {
            loadData(true);
        }, 10000);
        return () => clearInterval(interval);
    }, []);
    useEffect(() => {
        if (modal.show) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [modal.show]);

    const showAlert = (title, msg) => {
        setModal({ show: true, type: 'alert', title, msg, onConfirm: null });
    };

    const showConfirm = (title, msg, onConfirm) => {
        setModal({ show: true, type: 'confirm', title, msg, onConfirm });
    };

    const closeModal = () => {
        setModal({ ...modal, show: false });
    };

    const handleModalConfirm = () => {
        if (modal.onConfirm) modal.onConfirm();
        closeModal();
    };

    const loadData = async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            const [upRes, mineRes, pastRes] = await Promise.all([
                getUpcomingTournaments(user.id_profile),
                getMyTournaments(user.id_profile),
                getPastTournaments(user.id_profile)
            ]);

            setUpcoming(upRes.data);
            setMine(mineRes.data);
            setPast(pastRes.data);

            setUpcoming(upRes.data);
            setMine(mineRes.data);
            setPast(pastRes.data);

        } catch (err) {
            console.error(err);
            setError("Failed to load tournaments");
        } finally {
            setLoading(false);
        }
    };

    const handleJoin = async (id, isFull = false, isLocked = false) => {
        if (isLocked) {
            showAlert("Requirements Not Met", "Your ELO rating is too low to join this tournament. Keep playing to increase your ranking!");
            return;
        }
        if (isFull) {
            showAlert("Tournament Full", "This tournament is fully booked. You cannot subscribe.");
            return;
        }
        showConfirm("Join Tournament", "Are you sure you want to participate in this tournament?", async () => {
            try {
                await joinTournament(id, { id_profile: user.id_profile });
                loadData(); // Refresh all lists
                showAlert("Success!", "Joined successfully!");
            } catch (err) {
                showAlert("Error", err.response?.data?.error || "Failed to join");
            }
        });
    };

    const handleLeave = async (id) => {
        showConfirm("Leave Tournament?", "Are you sure you want to leave this tournament?", async () => {
            try {
                await leaveTournament(id, { id_profile: user.id_profile });
                loadData();
            } catch (err) {
                showAlert("Error", err.response?.data?.error || "Failed to leave");
            }
        });
    };

    if (loading) return <div className="p-8 text-center text-slate-500">Loading tournaments...</div>;

    return (
        <div className="tournaments-page">
            {/* Header */}
            <header className="tournaments-header">
                <div style={{ width: 32 }}></div> {/* Spacer for centering */}
                <h1 className="tournaments-title">Tournaments</h1>
                <button onClick={() => setShowInfo(true)} className="icon-btn">
                    <Info size={24} weight="regular" />
                </button>
            </header>

            <div className="tournaments-content">

                {/* Upcoming */}
                <section className="tournament-section">
                    <div className="section-header">
                        <h2 className="section-title">Upcoming Tournaments</h2>
                        <button className="see-all-link" onClick={() => navigate('/tournaments/list/upcoming')}>
                            See all
                        </button>
                    </div>
                    {upcoming.length === 0 ? <p className="empty-message">No upcoming tournaments.</p> : (
                        upcoming.slice(0, 2).map(t => (
                            <TournamentCard
                                key={t.id_tournament}
                                t={t}
                                type="upcoming"
                                onJoin={handleJoin}
                                userElo={user.current_elo || 0}
                            />
                        ))
                    )}
                </section>

                {/* My Tournaments */}
                <section className="tournament-section">
                    <div className="section-header">
                        <h2 className="section-title">My Tournaments</h2>
                        <button className="see-all-link" onClick={() => navigate('/tournaments/list/mine')}>
                            See all
                        </button>
                    </div>
                    {mine.length === 0 ? <p className="empty-message">You haven't joined any tournaments yet.</p> : (
                        <>
                            {/* Ongoing / Active Tournaments - Always show all */}
                            {mine.filter(t => t.status !== 'UPCOMING' && t.status !== 'prenotabile').map(t => (
                                <TournamentCard
                                    key={t.id_tournament}
                                    t={t}
                                    type="mine"
                                    onLeave={handleLeave}
                                />
                            ))}

                            {mine.some(t => t.status === 'UPCOMING' || t.status === 'prenotabile') && (
                                <div className="divider-container">
                                    <div className="divider-line"></div>
                                    <span className="divider-text">Next Tournament</span>
                                    <div className="divider-line"></div>
                                </div>
                            )}

                            {/* Upcoming / Future Tournaments - Limitable */}
                            {mine.filter(t => t.status === 'UPCOMING' || t.status === 'prenotabile').slice(0, viewAll.mine ? undefined : 1).map(t => (
                                <TournamentCard
                                    key={t.id_tournament}
                                    t={t}
                                    type="mine"
                                    onLeave={handleLeave}
                                />
                            ))}
                        </>
                    )}
                </section>

                {/* Past Tournaments */}
                <section className="tournament-section">
                    <div className="section-header">
                        <h2 className="section-title">Past Results</h2>
                        <button className="see-all-link" onClick={() => navigate('/tournaments/list/past')}>
                            See all
                        </button>
                    </div>
                    {past.length === 0 ? <p className="empty-message">No past tournament history.</p> : (
                        past.slice(0, 2).map(t => (
                            <TournamentCard
                                key={t.id_tournament}
                                t={t}
                                type="past"
                            />
                        ))
                    )}
                </section>
            </div>

            <BottomNav />

            {/* Info Modal */}
            <InfoModal
                isOpen={showInfo}
                onClose={() => setShowInfo(false)}
                title="Tournaments Guide"
            >
                <div>
                    <h3><Trophy size={24} color="#F59E0B" weight="duotone" /> How to Play</h3>
                    <div className="step-list">
                        <div className="step-item">
                            <div className="step-number">1</div>
                            <div className="step-content">
                                <h4>Enroll</h4>
                                <p>Browse <strong>Upcoming Tournaments</strong> and sign up! You can only join one at a time for the same time slot.</p>
                            </div>
                        </div>
                        <div className="step-item">
                            <div className="step-number">2</div>
                            <div className="step-content">
                                <h4>Compete</h4>
                                <p>When the times comes, enter the lobby and face opponents in a bracket-style knockout!</p>
                            </div>
                        </div>
                        <div className="step-item">
                            <div className="step-number">3</div>
                            <div className="step-content">
                                <h4>Win Glory</h4>
                                <p>Survive the rounds to win the Cup and boost your persistent <strong>Rank</strong>.</p>
                            </div>
                        </div>
                    </div>
                </div>
            </InfoModal>

            {/* Generic Alert/Confirm Modal */}
            {modal.show && (
                <div className="modal-overlay" onClick={closeModal} style={{ zIndex: 1100 }}>
                    <div
                        className="info-modal-content"
                        onClick={e => e.stopPropagation()}
                        style={{
                            textAlign: 'center',
                            maxWidth: '350px',
                            padding: '2rem',
                            height: 'auto'
                        }}
                    >
                        <h2 style={{
                            fontSize: '1.25rem',
                            fontWeight: '800',
                            marginBottom: '0.5rem',
                            color: 'var(--text-main)'
                        }}>
                            {modal.title}
                        </h2>
                        <p style={{
                            marginBottom: '1.5rem',
                            color: 'var(--text-light)'
                        }}>
                            {modal.msg}
                        </p>
                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                            {modal.type === 'confirm' && (
                                <button
                                    className="btn-unsubscribe"
                                    onClick={closeModal}
                                    style={{ border: 'none', background: '#f1f5f9' }}
                                >
                                    Cancel
                                </button>
                            )}
                            <button
                                className="btn-cta"
                                onClick={handleModalConfirm}
                                style={{
                                    fontSize: '0.9rem',
                                    padding: '0.75rem 1.5rem',
                                    width: 'auto',
                                    minWidth: '100px'
                                }}
                            >
                                {modal.type === 'confirm' ? 'Confirm' : 'OK'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
