import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Button from './Button';

const ProtectedRoute = ({ children }) => {
  const { status, retry } = useAuth();

  if (status === 'restoring') {
    return <p className="p-8 text-center" role="status">Signing you in...</p>;
  }

  if (status === 'unreachable') {
    return (
      <div className="p-8 text-center" role="alert">
        <p>We can't reach MediTrack right now. You are still signed in.</p>
        <Button onClick={retry}>Try again</Button>
      </div>
    );
  }

  if (status === 'signedOut') {
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default ProtectedRoute;
