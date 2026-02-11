import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { BookOpen, Trophy, User } from 'phosphor-react';
import './BottomNav.css';

export default function BottomNav() {
    const navigate = useNavigate();
    const location = useLocation();

    const getTabClass = (path) => {
        // Simple check: active if current path is exactly this or starts with it (for nested)
        const isActive = location.pathname === path || (path !== '/' && location.pathname.startsWith(path));
        return isActive ? 'nav-item active' : 'nav-item';
    };

    return (
        <div className="bottom-nav">
            <div className={getTabClass('/')} onClick={() => navigate('/')}>
                <BookOpen size={28} weight={location.pathname === '/' ? "fill" : "regular"} />
                <span>Stories</span>
            </div>

            <div className={getTabClass('/tournament')} onClick={() => navigate('/tournaments')}>
                <Trophy size={28} weight={location.pathname.startsWith('/tournament') ? "fill" : "regular"} />
                <span>Tournaments</span>
            </div>

            <div className={getTabClass('/profile')} onClick={() => navigate('/profile')}>
                <User size={28} weight={location.pathname.startsWith('/profile') ? "fill" : "regular"} />
                <span>Profile</span>
            </div>
        </div>
    );
}
