import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSocket } from '../services/socket';

export default function SessionManager() {
    const navigate = useNavigate();

    useEffect(() => {
        const socket = getSocket();

        const handleForceLogout = (data) => {
            console.log("Force logout received:", data);
            localStorage.removeItem('user');
            // We can use a custom event or just alert
            alert(data.message || "Session terminated from another location.");
            navigate('/login');
        };

        socket.on('force_logout', handleForceLogout);

        return () => {
            socket.off('force_logout', handleForceLogout);
        };
    }, [navigate]);

    return null;
}
