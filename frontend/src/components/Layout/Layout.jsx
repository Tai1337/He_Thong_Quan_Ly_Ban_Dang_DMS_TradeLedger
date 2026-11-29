import { useEffect, useState } from 'react';
import { getAdminSelectedDistributorId } from '../../utils/activeDistributor';
import DmsTopNav from './DmsTopNav';
import './DmsTopNav.css';

const Layout = ({ children, user, onLogout }) => {
  const [distributorKey, setDistributorKey] = useState(() => getAdminSelectedDistributorId());

  useEffect(() => {
    const handleDistChange = (e) => {
      setDistributorKey(String(e?.detail?.distributorId || getAdminSelectedDistributorId()));
    };
    window.addEventListener('dms:distributor-changed', handleDistChange);
    return () => window.removeEventListener('dms:distributor-changed', handleDistChange);
  }, []);

  return (
    <div className="dms-app-shell">
      <DmsTopNav user={user} onLogout={onLogout} />
      <main className="dms-page-viewport" key={`${user?.id || 'guest'}-${distributorKey}`}>
        {children}
      </main>
    </div>
  );
};

export default Layout;
