import ActivationForm from '../ui/activation-form';
export default async function ActivationPage({searchParams}:{searchParams:Promise<{token?:string}>}){
 const {token=''}=await searchParams;
 return <main className="authpage"><section className="authcard"><a className="brand" href="/">MicroFin<span>360</span></a><div className="eyebrow">SÉCURITÉ · COMPTE COLLABORATEUR</div><h1 className="heading">Activez votre accès</h1><p className="sub">Choisissez un mot de passe personnel pour finaliser votre invitation à MicroFin360.</p><ActivationForm token={token}/><p className="sub">Pour votre sécurité, le lien d’invitation ne peut être utilisé qu’une seule fois et expire après 48 heures.</p></section></main>;
}
