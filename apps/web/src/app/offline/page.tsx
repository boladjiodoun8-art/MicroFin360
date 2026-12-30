export default function OfflinePage() {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#F3F6FA', color: '#102B46' }}>
      <section style={{ maxWidth: 520, textAlign: 'center', background: '#fff', borderRadius: 18, padding: 32, boxShadow: '0 12px 40px rgba(16,43,70,.08)' }}>
        <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 2, color: '#20B89A' }}>GESTmFin360</div>
        <h1 style={{ fontSize: 28, margin: '16px 0 8px' }}>Connexion indisponible</h1>
        <p style={{ lineHeight: 1.65, color: '#526273' }}>La connexion Internet est interrompue. Les écrans déjà chargés restent accessibles, mais les opérations qui nécessitent le serveur ne sont pas encore confirmées.</p>
        <p style={{ lineHeight: 1.65, color: '#526273' }}>Ne répétez pas une opération financière si son statut est incertain. Rétablissez la connexion puis vérifiez son état.</p>
        <a href="/dashboard" style={{ display: 'inline-block', marginTop: 12, borderRadius: 10, padding: '12px 18px', background: '#102B46', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>Réessayer</a>
      </section>
    </main>
  );
}
