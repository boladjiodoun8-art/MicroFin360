import ActivationForm from '../ui/activation-form';
export const metadata = { title: 'Activer mon compte | MicroFin360', referrer: 'no-referrer' as const };
export default async function ActivationPage({searchParams}:{searchParams:Promise<{token?:string}>}){
 const {token=''}=await searchParams;
 return <main className="loginpage"><section className="loginvisual"><div className="brand">MicroFin<span>360</span></div><div><h1>Votre accès professionnel commence ici.</h1><p>Activez votre compte personnel et rejoignez l’espace sécurisé de votre institution.</p></div><small>MICROFIN360 · ACCÈS COLLABORATEUR</small></section><section className="loginform"><div className="formbox"><div className="eyebrow">SÉCURITÉ · ACTIVATION</div><h2>Activez votre accès.</h2><p>Choisissez un mot de passe personnel pour finaliser votre invitation.</p><ActivationForm token={token}/><p className="formswitch">Ce lien est à usage unique et expire après 48 heures. En cas d’expiration, contactez votre administrateur.</p></div></section></main>;
}
