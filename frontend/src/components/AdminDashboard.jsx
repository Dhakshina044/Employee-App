export default function AdminDashboard({ user }) {
  return (
    <section className="admin-card">
      <h2>Welcome, {user.name}</h2>
      <p>
        Access ur Profile 
      </p>
    </section>
  );
}