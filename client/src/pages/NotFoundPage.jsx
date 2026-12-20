import { Link } from 'react-router-dom';

function NotFoundPage() {
  return (
    <div className="container py-5 text-center">
      <h1 className="display-5 fw-bold mb-3">404</h1>
      <p className="text-secondary mb-4">The requested page could not be found.</p>
      <Link to="/" className="btn btn-primary">
        Back to Home
      </Link>
    </div>
  );
}

export default NotFoundPage;
