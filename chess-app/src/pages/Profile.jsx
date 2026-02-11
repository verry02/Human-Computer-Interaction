import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BottomNav from '../components/BottomNav';
import { LogOut } from 'lucide-react';
import { Trophy, User as UserIcon, Info, TrendUp as LineChartIcon } from 'phosphor-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { API_URL } from '../services/api'; // Ensure this matches existing import
import { logoutSocket } from '../services/socket';
import InfoModal from '../components/InfoModal';
import './Profile.css';

export default function Profile() {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showInfo, setShowInfo] = useState(false);
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

    useEffect(() => {
        const storedUser = JSON.parse(localStorage.getItem('user'));
        if (!storedUser) {
            navigate('/login');
            return;
        }

        const fetchProfile = async () => {
            try {
                // 1. Get Profile Details
                const resProfile = await fetch(`${API_URL}/profile/${storedUser.id_profile}`);
                if (!resProfile.ok) throw new Error('Failed to fetch profile');
                const profileData = await resProfile.json();
                setUser(profileData);

                // 2. Get ELO History
                const resHistory = await fetch(`${API_URL}/profile/${storedUser.id_profile}/elo-history`);
                if (resHistory.ok) {
                    const historyData = await resHistory.json();
                    // Format data for graph: date (DD MMM) and elo
                    const formattedHistory = historyData.map(h => {
                        const date = new Date(h.timestamp);
                        return {
                            date: `${date.getDate()} ${date.toLocaleString('default', { month: 'short' }).toUpperCase()}`,
                            elo: h.elo
                        };
                    });
                    setHistory(formattedHistory);
                }
            } catch (err) {
                console.error(err);
                // Fallback to local storage if API fails
                setUser(storedUser);
            } finally {
                setLoading(false);
            }
        };

        fetchProfile();
    }, [navigate]);

    const handleLogout = () => {
        // Invalidate server session
        logoutSocket();
        // Clear local storage
        localStorage.removeItem('user');
        // Navigate to login
        navigate('/login');
    };

    const handleLogoutClick = () => {
        setShowLogoutConfirm(true);
    };

    const handleLogoutCancel = () => {
        setShowLogoutConfirm(false);
    };

    const handleLogoutConfirm = () => {
        setShowLogoutConfirm(false);
        handleLogout();
    };

    if (loading) return <div className="loading-container">Loading...</div>;

    // Default image fallback
    const avatarSrc = user?.image_path
        ? (user.image_path.startsWith('http') ? user.image_path : `${API_URL}/${user.image_path.replace(/^\//, '')}`)
        : '/assets/default_avatar.png'; // Make sure this path is correct relative to public

    const flagCode = user?.nationality ? user.nationality.toLowerCase() : 'un';
    const flagSrc = `https://flagcdn.com/w40/${flagCode}.png`;

    // Calculate best ELO from history or current
    const bestElo = history.length > 0
        ? Math.max(...history.map(h => h.elo))
        : (user?.current_elo || 0);

    return (
        <div className="home-page">
            {/* Header matching App style */}
            <header className="page-header">
                <div className="profile-header-row">
                    <button
                        className="profile-info-btn"
                        onClick={handleLogoutClick}
                        title="Log Out"
                    >
                        <LogOut size={22} color="#dc2626" />
                    </button>
                    <h1 className="profile-title">Profile</h1>
                    <button
                        className="profile-info-btn"
                        onClick={() => setShowInfo(true)}
                    >
                        <Info size={24} weight="regular" color="#334155" />
                    </button>
                </div>
            </header>

            <div className="profile-container">
                {/* Avatar Section */}
                <div className="profile-avatar-wrapper">
                    <img
                        src={avatarSrc}
                        alt="Profile"
                        className="profile-avatar"
                        onError={(e) => { e.target.src = '/assets/default_avatar.png'; }}
                    />
                    <div className="profile-flag" title={`Nationality: ${user?.nationality?.toUpperCase() || 'N/A'}`}>
                        <img
                            src={flagSrc}
                            alt="Flag"
                            onError={(e) => { e.target.style.display = 'none'; }} // Hide if invalid code
                        />
                    </div>
                </div>

                <h2 className="profile-username">{user?.username || 'User'}</h2>
                <p className="profile-level">Level {user?.checkpoint || 0}</p>

                {/* Stats Grid */}
                <div className="stats-grid">
                    <div className="stat-box">
                        <div className="stat-value">{user?.tournaments_played || 0}</div>
                        <div className="stat-label">Tournaments Played</div>
                    </div>
                    <div className="stat-box">
                        <div className="stat-value">{user?.tournaments_won || 0}</div>
                        <div className="stat-label">Tournaments Won</div>
                    </div>
                </div>

                {/* ELO Graph */}
                <div className="graph-section">
                    <div className="graph-header">
                        <span className="graph-title">ELO Trend</span>
                        <div className="elo-stats">
                            <div className="elo-item current">
                                <span className="elo-label">Current</span>
                                <span className="elo-value">{user?.current_elo || 0}</span>
                            </div>
                            <div className="elo-divider"></div>
                            <div className="elo-item best">
                                <span className="elo-label">Best</span>
                                <span className="elo-value">{bestElo}</span>
                            </div>
                        </div>
                    </div>

                    <div style={{ width: '100%', height: 200 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={history}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                                <XAxis
                                    dataKey="date"
                                    tick={{ fontSize: 10 }}
                                    tickLine={false}
                                    axisLine={true}
                                />
                                <YAxis
                                    domain={['auto', 'auto']}
                                    hide={false}
                                    tick={{ fontSize: 10 }}
                                    width={30}
                                />
                                <Tooltip
                                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }}
                                />
                                <Line
                                    type="monotone"
                                    dataKey="elo"
                                    stroke="var(--text-main)"
                                    strokeWidth={2}
                                    dot={false}
                                    activeDot={{ r: 4 }}
                                />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>


            </div>

            <BottomNav />

            <InfoModal isOpen={showInfo} onClose={() => setShowInfo(false)} title="Your Legend">
                <h3><UserIcon size={24} color="#4F46E5" weight="duotone" /> Profile Guide</h3>
                <div className="step-list">
                    <div className="step-item">
                        <div className="step-number">1</div>
                        <div className="step-content">
                            <h4>Identity</h4>
                            <p>
                                This is you! Your <strong>Avatar</strong> and <strong>Flag</strong> show the world who you are.
                            </p>
                        </div>
                    </div>

                    <div className="step-item">
                        <div className="step-number">2</div>
                        <div className="step-content">
                            <h4>Battle Record</h4>
                            <p>
                                Track your conquests! See how many tournaments you've played and won.
                            </p>
                        </div>
                    </div>

                    <div className="step-item">
                        <div className="step-number">3</div>
                        <div className="step-content">
                            <h4>Power Level</h4>
                            <p>
                                Watch your strength grow! The <strong>ELO Graph</strong> charts your journey to becoming a Grandmaster.
                            </p>
                        </div>
                    </div>
                </div>
            </InfoModal>

            {/* Logout Confirmation Modal */}
            {showLogoutConfirm && (
                <div className="logout-modal-overlay" onClick={handleLogoutCancel}>
                    <div className="logout-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="logout-modal-icon">
                            <LogOut size={48} color="#dc2626" />
                        </div>
                        <h2 className="logout-modal-title">Log Out?</h2>
                        <p className="logout-modal-message">
                            Are you sure you want to log out? You will need to sign in again to access your profile.
                        </p>
                        <div className="logout-modal-actions">
                            <button
                                className="logout-modal-btn logout-modal-cancel"
                                onClick={handleLogoutCancel}
                            >
                                Cancel
                            </button>
                            <button
                                className="logout-modal-btn logout-modal-confirm"
                                onClick={handleLogoutConfirm}
                            >
                                Yes, Log Out
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
