import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';

function MainLayout() {
  return (
    <div className="d-flex flex-column min-vh-100">
      <Navbar />
      <main className="flex-grow-1 py-4 py-md-5">
        <Outlet />
      </main>
      <footer className="bg-white border-top py-3 mt-auto">
        <div className="container text-center text-muted small">
          IncidentDesk – Cloud Incident Management System
        </div>
      </footer>
    </div>
  );
}

export default MainLayout;
