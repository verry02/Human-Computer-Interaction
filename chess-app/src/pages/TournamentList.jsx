import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import BottomNav from '../components/BottomNav';
import { ArrowLeft as BackIcon, Info as InfoIcon } from 'lucide-react';
import { MagnifyingGlass, Funnel, SortAscending, ArrowUp, ArrowDown, TextAa, Trophy, Clock, Users, X } from 'phosphor-react';
import { getUpcomingTournaments, getMyTournaments, getPastTournaments, joinTournament, leaveTournament } from '../services/api';
import TournamentCard from '../components/TournamentCard';
import InfoModal from '../components/InfoModal';
import './TournamentList.css';
import './Tournaments.css'; // Reusing some shared styles overlay

export default function TournamentList() {
    const { type } = useParams(); // 'upcoming', 'mine', 'past'
    const navigate = useNavigate();
    const user = JSON.parse(localStorage.getItem('user'));

    const [tournaments, setTournaments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [showInfo, setShowInfo] = useState(false);

    // Sort & Filter State
    const [sortModalOpen, setSortModalOpen] = useState(false);
    const [filterModalOpen, setFilterModalOpen] = useState(false);

    const [sortBy, setSortBy] = useState('date'); // date, name, players, level
    const [sortOrder, setSortOrder] = useState('asc'); // asc, desc
    const [filters, setFilters] = useState({
        dateFrom: '', // Date range start (YYYY-MM-DD)
        dateTo: '', // Date range end (YYYY-MM-DD)
        levels: [], // 'Beginner', 'Intermediate', 'Advanced', 'Master', 'Grand Master'
        times: [] // '5', '10', '15' (minutes)
    });

    const [modal, setModal] = useState({ show: false, type: 'alert', title: '', msg: '', onConfirm: null });

    // Load Data based on Type
    useEffect(() => {
        loadData();
    }, [type]);

    // Scroll Lock for modals
    useEffect(() => {
        if (sortModalOpen || filterModalOpen || modal.show || showInfo) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
    }, [sortModalOpen, filterModalOpen, modal.show, showInfo]);

    const loadData = async () => {
        setLoading(true);
        try {
            let res;
            if (type === 'upcoming') {
                res = await getUpcomingTournaments(user.id_profile);
            } else if (type === 'mine') {
                res = await getMyTournaments(user.id_profile);
            } else if (type === 'past') {
                res = await getPastTournaments(user.id_profile);
            }
            setTournaments(res?.data || []);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    // --- Actions ---
    const showAlert = (title, msg) => setModal({ show: true, type: 'alert', title, msg });
    const showConfirm = (title, msg, onConfirm) => setModal({ show: true, type: 'confirm', title, msg, onConfirm });
    const closeModal = () => setModal({ ...modal, show: false });

    const handleJoin = async (id, isFull = false, isLocked = false) => {
        if (isLocked) {
            showAlert("Requirements Not Met", "Your ELO rating is too low to join this tournament. Keep playing to increase your ranking!");
            return;
        }
        if (isFull) {
            showAlert("Tournament Full", "This tournament is fully booked. You cannot subscribe.");
            return;
        }
        showConfirm("Join Tournament", "Are you sure you want to participate?", async () => {
            try {
                await joinTournament(id, { id_profile: user.id_profile });
                loadData();
                showAlert("Success!", "Joined successfully!");
            } catch (err) {
                showAlert("Error", err.response?.data?.error || "Failed");
            }
        });
    };

    const handleLeave = async (id) => {
        showConfirm("Leave Tournament?", "Are you sure you want to leave?", async () => {
            try {
                await leaveTournament(id, { id_profile: user.id_profile });
                loadData();
            } catch (err) {
                showAlert("Error", err.response?.data?.error || "Failed");
            }
        });
    };

    // --- Filtering & Sorting Logic ---
    const processedTournaments = useMemo(() => {
        let result = [...tournaments];

        // 1. Search (Name)
        if (searchTerm) {
            const lower = searchTerm.toLowerCase();
            result = result.filter(t => t.name.toLowerCase().includes(lower) || t.level_name?.toLowerCase().includes(lower));
        }

        // 2. Filters
        // Filter by date range
        if (filters.dateFrom || filters.dateTo) {
            result = result.filter(t => {
                const tDate = new Date(t.start_date);
                const fromDate = filters.dateFrom ? new Date(filters.dateFrom) : null;
                const toDate = filters.dateTo ? new Date(filters.dateTo) : null;

                if (fromDate && toDate) {
                    return tDate >= fromDate && tDate <= toDate;
                } else if (fromDate) {
                    return tDate >= fromDate;
                } else if (toDate) {
                    return tDate <= toDate;
                }
                return true;
            });
        }

        // Filter by levels
        if (filters.levels.length > 0) {
            result = result.filter(t => {
                return filters.levels.some(level =>
                    t.level_name?.toLowerCase().includes(level.toLowerCase())
                );
            });
        }

        // Filter by time (minutes)
        if (filters.times.length > 0) {
            result = result.filter(t => {
                const tcLower = t.time_control.toLowerCase();
                return filters.times.some(time => {
                    return tcLower.includes(`${time} min`) || tcLower.includes(`${time}min`);
                });
            });
        }

        // 3. Sorting
        result.sort((a, b) => {
            let comparison = 0;

            switch (sortBy) {
                case 'date':
                    comparison = new Date(a.start_date) - new Date(b.start_date);
                    break;
                case 'name':
                    comparison = a.name.localeCompare(b.name);
                    break;
                case 'players':
                    comparison = a.current_players - b.current_players;
                    break;
                case 'level':
                    const levelOrder = { beginner: 1, intermediate: 2, advanced: 3, master: 4, 'grand master': 5 };
                    const aLevel = levelOrder[a.level_name?.toLowerCase()] || 0;
                    const bLevel = levelOrder[b.level_name?.toLowerCase()] || 0;
                    comparison = aLevel - bLevel;
                    break;
                default:
                    comparison = 0;
            }

            return sortOrder === 'asc' ? comparison : -comparison;
        });

        return result;
    }, [tournaments, searchTerm, sortBy, filters]);

    const pageTitle = type === 'upcoming' ? 'Upcoming' : type === 'mine' ? 'Subscribed' : 'Past Results';

    return (
        <div className="tournament-list-page">
            <div className="list-header-container">
                <div className="header-top-row">
                    <button className="icon-btn" onClick={() => navigate('/tournaments')}>
                        <BackIcon size={24} color="#334155" />
                    </button>
                    <h1 className="list-title">{pageTitle}</h1>
                    <button className="icon-btn" onClick={() => setShowInfo(true)}>
                        <InfoIcon size={24} color="#334155" />
                    </button>
                </div>

                <div className="filter-row">
                    <div className="search-input-container">
                        <MagnifyingGlass className="search-icon" size={20} weight="bold" />
                        <input
                            type="text"
                            className="search-input"
                            placeholder="Search tournaments..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <button className={`filter-btn ${sortModalOpen ? 'active' : ''}`} onClick={() => setSortModalOpen(true)}>
                        <SortAscending size={20} weight="bold" />
                    </button>
                    <button className={`filter-btn ${filterModalOpen || filters.dateFrom || filters.dateTo || filters.levels.length > 0 || filters.times.length > 0 ? 'active' : ''}`} onClick={() => setFilterModalOpen(true)}>
                        <Funnel size={20} weight="bold" />
                    </button>
                </div>

                {/* Active Filters Pills */}
                {(filters.dateFrom || filters.dateTo || filters.levels.length > 0 || filters.times.length > 0 || sortBy !== 'date' || sortOrder !== 'asc') && (
                    <div className="active-filters-container">
                        {(filters.dateFrom || filters.dateTo) && (
                            <div className="active-filter-pill date-pill">
                                <span>
                                    {filters.dateFrom && filters.dateTo
                                        ? `${new Date(filters.dateFrom).toLocaleDateString()} - ${new Date(filters.dateTo).toLocaleDateString()}`
                                        : filters.dateFrom
                                            ? `From ${new Date(filters.dateFrom).toLocaleDateString()}`
                                            : `Until ${new Date(filters.dateTo).toLocaleDateString()}`
                                    }
                                </span>
                                <button
                                    className="pill-remove-btn"
                                    onClick={() => setFilters(prev => ({
                                        ...prev,
                                        dateFrom: '',
                                        dateTo: ''
                                    }))}
                                    aria-label="Remove date filter"
                                >
                                    <X size={14} weight="bold" />
                                </button>
                            </div>
                        )}
                        {filters.levels.map(level => (
                            <div key={level} className="active-filter-pill level-pill">
                                <span>{level}</span>
                                <button
                                    className="pill-remove-btn"
                                    onClick={() => setFilters(prev => ({
                                        ...prev,
                                        levels: prev.levels.filter(l => l !== level)
                                    }))}
                                    aria-label={`Remove ${level} filter`}
                                >
                                    <X size={14} weight="bold" />
                                </button>
                            </div>
                        ))}
                        {filters.times.map(time => (
                            <div key={time} className="active-filter-pill time-pill">
                                <span>{time} min</span>
                                <button
                                    className="pill-remove-btn"
                                    onClick={() => setFilters(prev => ({
                                        ...prev,
                                        times: prev.times.filter(t => t !== time)
                                    }))}
                                    aria-label={`Remove ${time} minute filter`}
                                >
                                    <X size={14} weight="bold" />
                                </button>
                            </div>
                        ))}
                        {(sortBy !== 'date' || sortOrder !== 'asc') && (
                            <div className="active-filter-pill sort-pill">
                                <span>
                                    {sortBy === 'date' && (sortOrder === 'asc' ? 'Date ↑' : 'Date ↓')}
                                    {sortBy === 'name' && (sortOrder === 'asc' ? 'Name A-Z' : 'Name Z-A')}
                                    {sortBy === 'players' && (sortOrder === 'asc' ? 'Players ↑' : 'Players ↓')}
                                    {sortBy === 'level' && (sortOrder === 'asc' ? 'Level ↑' : 'Level ↓')}
                                </span>
                                <button
                                    className="pill-remove-btn"
                                    onClick={() => { setSortBy('date'); setSortOrder('asc'); }}
                                    aria-label="Reset sort"
                                >
                                    <X size={14} weight="bold" />
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="list-content">
                <div className="results-count">Showing {processedTournaments.length} results</div>
                {loading ? <p>Loading...</p> : (
                    processedTournaments.length > 0 ? (
                        processedTournaments.map(t => (
                            <TournamentCard
                                key={t.id_tournament}
                                t={t}
                                type={type}
                                onJoin={handleJoin}
                                onLeave={handleLeave}
                                userElo={user.current_elo || 0}
                            />
                        ))
                    ) : (
                        <p className="empty-message">No tournaments found matching your criteria.</p>
                    )
                )}
            </div>

            <BottomNav />

            {/* General Info Modal (Guide) */}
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

            {/* SORT MODAL */}
            <InfoModal isOpen={sortModalOpen} onClose={() => setSortModalOpen(false)} title="Sort by">
                <div className="filter-modal-content">
                    <div className="sort-section">
                        {[
                            { value: 'date', label: 'Date', icon: <Clock size={20} /> },
                            { value: 'name', label: 'Name', icon: <TextAa size={20} /> },
                            { value: 'players', label: 'Participants', icon: <Users size={20} /> },
                            { value: 'level', label: 'Level', icon: <Trophy size={20} /> }
                        ].map(option => (
                            <div
                                key={option.value}
                                className={`sort-option ${sortBy === option.value ? 'active' : ''}`}
                                onClick={() => setSortBy(option.value)}
                            >
                                {option.icon}
                                <span>{option.label}</span>
                                {sortBy === option.value && <div className="check-mark">✓</div>}
                            </div>
                        ))}
                    </div>
                    <div className="sort-order-section">
                        <button
                            className={`order-btn ${sortOrder === 'asc' ? 'active' : ''}`}
                            onClick={() => setSortOrder('asc')}
                        >
                            <ArrowUp size={16} weight="bold" />
                            Ascending
                        </button>
                        <button
                            className={`order-btn ${sortOrder === 'desc' ? 'active' : ''}`}
                            onClick={() => setSortOrder('desc')}
                        >
                            <ArrowDown size={16} weight="bold" />
                            Descending
                        </button>
                    </div>
                    <div className="modal-actions">
                        <button className="btn-reset" onClick={() => { setSortBy('date'); setSortOrder('asc'); }}>Reset</button>
                        <button className="btn-cta" onClick={() => setSortModalOpen(false)}>Apply</button>
                    </div>
                </div>
            </InfoModal>

            {/* FILTER MODAL */}
            <InfoModal isOpen={filterModalOpen} onClose={() => setFilterModalOpen(false)} title="Filter by">
                <div className="filter-modal-content">
                    {/* Date Filter */}
                    <div className="filter-section">
                        <label className="filter-label">📅 Date Range</label>
                        <div className="date-range-inputs">
                            <div className="date-input-group">
                                <label className="date-input-label">From</label>
                                <input
                                    type="date"
                                    className="date-input"
                                    value={filters.dateFrom}
                                    onChange={(e) => setFilters(prev => ({ ...prev, dateFrom: e.target.value }))}
                                />
                            </div>
                            <div className="date-input-group">
                                <label className="date-input-label">To</label>
                                <input
                                    type="date"
                                    className="date-input"
                                    value={filters.dateTo}
                                    onChange={(e) => setFilters(prev => ({ ...prev, dateTo: e.target.value }))}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Level Filter */}
                    <div className="filter-section">
                        <label className="filter-label">🏆 Level</label>
                        <div className="chip-group">
                            {['Beginner', 'Intermediate', 'Advanced', 'Master', 'Grand Master'].map(level => (
                                <button
                                    key={level}
                                    className={`filter-chip ${filters.levels.includes(level) ? 'selected' : ''}`}
                                    onClick={() => {
                                        setFilters(prev => {
                                            const exists = prev.levels.includes(level);
                                            return { ...prev, levels: exists ? prev.levels.filter(l => l !== level) : [...prev.levels, level] };
                                        });
                                    }}
                                >
                                    {level}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Time Filter */}
                    <div className="filter-section">
                        <label className="filter-label">⏱️ Time Control</label>
                        <div className="chip-group">
                            {['5', '10', '15'].map(time => (
                                <button
                                    key={time}
                                    className={`filter-chip ${filters.times.includes(time) ? 'selected' : ''}`}
                                    onClick={() => {
                                        setFilters(prev => {
                                            const exists = prev.times.includes(time);
                                            return { ...prev, times: exists ? prev.times.filter(t => t !== time) : [...prev.times, time] };
                                        });
                                    }}
                                >
                                    {time} min
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="modal-actions">
                        <button className="btn-reset" onClick={() => setFilters({ dateFrom: '', dateTo: '', levels: [], times: [] })}>Reset</button>
                        <button className="btn-cta" onClick={() => setFilterModalOpen(false)}>Apply</button>
                    </div>
                </div>
            </InfoModal>

            {/* Generic Alert Logic*/}
            {modal.show && (
                <div className="modal-overlay" onClick={closeModal} style={{ zIndex: 1200 }}>
                    <div className="info-modal-content" onClick={e => e.stopPropagation()} style={{ textAlign: 'center', padding: '2rem' }}>
                        <h3>{modal.title}</h3>
                        <p>{modal.msg}</p>
                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '1rem' }}>
                            {modal.type === 'confirm' && <button className="btn-unsubscribe" onClick={closeModal}>Cancel</button>}
                            <button className="btn-cta" onClick={() => { if (modal.onConfirm) modal.onConfirm(); closeModal(); }}>Confirm</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
