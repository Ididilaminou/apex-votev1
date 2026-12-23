import { FormEvent, useEffect, useState } from "react";
import { api, loadSession } from "../api";
import { useAuth } from "../auth";
import { assetUrl } from "../utils";
import { AccountSettings } from "./Account";

type Election = { id:string; nom:string; description:string|null; type:string; committee_id:string; ouverture:string; fermeture:string; classe_cible:string|null; max_choix:number; vote_blanc:boolean; mode_vote:"presentiel"|"distance"; statut:string };
type Committee = { id:string; nom:string; description:string|null; logo_url:string|null; actif:boolean };
type Student = { id:string; matricule:string; nom:string; prenom:string; classe:string|null; filiere:string|null; email:string|null; telephone:string|null; actif:boolean };
type Staff = { id:string; email:string; nom:string; role:string; committee_id:string|null; permission:string|null; actif:boolean };
type Candidate = { id:string; election_id:string; libelle:string; candidat_nom:string|null; slogan:string|null; programme:string|null; photo_url:string|null; affiche_url:string|null; numero:number|null };
type Audit = { id:number; acteur_id:string|null; action:string; details:Record<string,unknown>|null; date:string; hash:string };
type Participation = { eligibles:number; votants:number; restants:number; taux:number; par_classe:{classe:string;eligibles:number;ont_vote:number;restants:number}[] };
type Result = { election_id:string; nom:string; statut:string; votants:number; bulletins:number; blancs:number; exprimes:number; resultats:{candidate_id:string;libelle:string;voix:number;pourcentage:number}[]; egalite_en_tete:boolean; integrite_ok:boolean; anomalies:string[] };
type DashboardData = {etudiants_actifs:number;comites_actifs:number;elections_par_statut:Record<string,number>};

async function authedFetch(path:string,init:RequestInit={}){
  const s=loadSession();
  const headers=new Headers(init.headers);
  if(s) headers.set("Authorization","Bearer "+s.token);
  return fetch(`http://${window.location.hostname}:8000${path}`,{...init,headers});
}
async function downloadAuth(path:string,filename:string,notify:(v:string)=>void){
  const r=await authedFetch(path);
  if(!r.ok){notify("Téléchargement impossible");return}
  const blob=await r.blob(); const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download=filename; a.click(); URL.revokeObjectURL(url);
}
async function importStudents(file:File,reload:()=>Promise<void>,notify:(v:string)=>void){
  const body=new FormData(); body.append("file",file);
  const r=await authedFetch("/students/import",{method:"POST",body});
  if(!r.ok){let message="Import impossible"; try{const data=await r.json(); if(typeof data.detail==="string") message=data.detail}catch{/* non json */} notify(message); return}
  const blob=await r.blob(); const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download="import_etudiants.xlsx"; a.click(); URL.revokeObjectURL(url);
  notify(`Import terminé : ${r.headers.get("X-Importes")??"?"} créés, ${r.headers.get("X-Rejetes")??"?"} rejetés. Le fichier téléchargé contient les mots de passe temporaires.`);
  await reload();
}
function formatDate(v:string){ return new Date(v).toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short"}) }
function dateTimeLocal(v:string){const date=new Date(v);date.setMinutes(date.getMinutes()-date.getTimezoneOffset());return date.toISOString().slice(0,16)}
function statusLabel(s:string){ return ({brouillon:"Brouillon",ouverte:"En cours",close:"Clôturé",depouillee:"Dépouillé",publiee:"Publié"} as Record<string,string>)[s] ?? s }
function committeeMission(name:string){
  const normalized=name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
  if(normalized.includes("COMIAI")) return {
    title:"Miss & Mister IAI",
    description:"Votre commission prépare les élections Miss et Mister IAI : créez le scrutin individuel, puis renseignez les candidates et candidats, leurs photos et leurs présentations.",
    electionHint:"Pour Miss et Mister IAI, choisissez « Élection individuelle » et ajoutez chaque candidate ou candidat comme un choix distinct.",
    defaultType:"individuel",
  };
  if(normalized.includes("COMEL")) return {
    title:"Bureau étudiant & délégués",
    description:"Votre commission prépare les élections du bureau étudiant et des délégués de classe. Créez un scrutin sur listes pour le bureau ou un scrutin individuel pour les délégués.",
    electionHint:"Choisissez « Élection sur liste » pour le bureau étudiant ou « Élection individuelle » pour les délégués de classe.",
    defaultType:"liste",
  };
  return {
    title:"Scrutins de votre commission",
    description:"Votre commission prépare les scrutins qui lui sont attribués, configure leur période et leur mode de vote, puis renseigne les listes, candidatures ou réponses.",
    electionHint:"Choisissez le format correspondant à votre scrutin : listes, candidats individuels ou référendum.",
    defaultType:"liste",
  };
}

export default function StaffDashboard(){
  const {session,logout,updateIdentity}=useAuth(); const role=session?.role??"";
  const [tab,setTab]=useState("aperçu"); const [notice,setNotice]=useState(""); const [error,setError]=useState(""); const [loading,setLoading]=useState(true);
  const [elections,setElections]=useState<Election[]>([]); const [committees,setCommittees]=useState<Committee[]>([]); const [students,setStudents]=useState<Student[]>([]); const [staff,setStaff]=useState<Staff[]>([]); const [audit,setAudit]=useState<Audit[]>([]);
  const [dashboard,setDashboard]=useState<DashboardData|null>(null);
  const ownCommittee=committees.find(committee=>committee.id===session?.committee_id)??null;

  const load=async()=>{ setError(""); setLoading(true); try {
    setElections(await api<Election[]>("/elections"));
    if(role==="admin"||role==="comite") setCommittees(await api<Committee[]>("/committees"));
    if(role==="admin"){ setStudents(await api<Student[]>("/students?limit=100")); setStaff(await api<Staff[]>("/admin/users")); setDashboard(await api<DashboardData>("/admin/dashboard")); setAudit(await api<Audit[]>("/audit?limit=200")); }
    if(role==="auditeur") setAudit(await api<Audit[]>("/audit?limit=200"));
  }catch(e){ setError(e instanceof Error?e.message:"Chargement impossible") }finally{setLoading(false)}};
  useEffect(()=>{void load()},[role]);
  const notify=(m:string)=>{setNotice(m);window.setTimeout(()=>setNotice(""),4000)};

  const tabs=role=== "admin"
    ? [["aperçu","Tableau de bord"],["elections","Scrutins"],["etudiants","Étudiants"],["comites","Comités"],["personnel","Personnel"],["audit","Audit & traçabilité"],["compte","Mon compte"]]
    : role=== "comite"
      ? [["aperçu","Tableau de bord"],["mandat","Mon comité"],["elections","Mes scrutins"],["candidatures","Candidatures"],["compte","Mon compte"]]
      : [["aperçu","Tableau de bord"],["elections","Observation"],["audit","Journal d'audit"],["compte","Mon compte"]];

  return <div className="operations-shell">
    <aside className="operations-sidebar">
      <div className="operations-brand"><img src="/iai-logo.png" alt="IAI-Cameroun"/><span>APEX</span><b>VOTE</b><small>{role=== "admin"?"Administration":role=== "comite"?"Commission électorale":"Audit indépendant"}</small></div>
      <div className="operations-profile"><div className="operations-avatar">{(session?.nom?.[0]??"A").toUpperCase()}</div><div><strong>{session?.prenom?`${session.prenom} ${session.nom}`:session?.nom}</strong><span>{role==="comite"?(ownCommittee?.nom??"Comité"):role}</span></div></div>
      <nav aria-label="Navigation du personnel">{tabs.map(([key,label])=><button key={key} className={tab===key?"active":""} aria-current={tab===key?"page":undefined} onClick={()=>setTab(key)}>{label}</button>)}</nav>
      <button className="operations-logout" onClick={logout}>Déconnexion</button>
    </aside>
    <main className="operations-main">
      <header className="operations-header"><div><span className="operations-kicker"><i /> IAI-Cameroun · Système électoral</span><h1>{tabs.find(t=>t[0]===tab)?.[1]}</h1></div><div className="operations-header-actions"><a className="operations-reference" href="/references/code-electoral-revise.pdf" target="_blank" rel="noreferrer">Code électoral <span aria-hidden="true">↗</span></a><button className="operations-refresh" onClick={load}>↻ <span>Actualiser</span></button></div></header>
      {notice&&<div className="operations-toast success">{notice}</div>} {error&&<div className="operations-toast danger">{error}</div>}
      {tab=== "aperçu"&&(loading?<div className="operations-loading" role="status"><span>AV</span><strong>Lecture de votre espace…</strong><small>Les actions affichées seront adaptées à votre rôle et à votre périmètre.</small></div>:error&&!elections.length&&!committees.length&&!students.length&&!staff.length&&!audit.length?<div className="operations-loading is-error" role="alert"><strong>Les données de votre espace sont indisponibles.</strong><small>Vérifiez la connexion au serveur, puis réessayez.</small><button className="operations-primary" type="button" onClick={()=>void load()}>Réessayer</button></div>:<Overview role={role} elections={elections} students={students} staff={staff} committees={committees} auditEntries={audit.length} dashboard={dashboard} name={session?.prenom||session?.nom||"collègue"} permission={session?.permission??null} onNavigate={setTab}/>)}
      {tab=== "mandat"&&role==="comite"&&<CommitteeMandate committee={ownCommittee} permission={session?.permission??null} onCreateElection={()=>setTab("elections")}/>}
      {tab=== "elections"&&<Elections role={role} elections={elections} committees={committees} reload={load} notify={notify} committeeId={session?.committee_id??null} committeeName={ownCommittee?.nom??""} permission={session?.permission??null}/>}
      {tab=== "etudiants"&&role=== "admin"&&<Students students={students} reload={load} notify={notify}/>} 
      {tab=== "comites"&&role=== "admin"&&<Committees committees={committees} reload={load} notify={notify} role={role}/>}
      {tab=== "personnel"&&role=== "admin"&&<Personnel staff={staff} committees={committees} reload={load} notify={notify}/>} 
      {tab=== "audit"&&(role=== "admin"||role=== "auditeur")&&<AuditView entries={audit} reload={load}/>} 
      {tab=== "compte"&&<AccountSettings student={false} onSaved={profile=>updateIdentity(profile.nom,profile.prenom)}/>}
      {tab=== "candidatures"&&role=== "comite"&&<CommitteeCandidatures elections={elections} permission={session?.permission??null} notify={notify}/>}
    </main>
  </div>
}

function Overview({role,elections,students,staff,committees,auditEntries,dashboard,name,permission,onNavigate}:{role:string;elections:Election[];students:Student[];staff:Staff[];committees:Committee[];auditEntries:number;dashboard:DashboardData|null;name:string;permission:string|null;onNavigate:(tab:string)=>void}){
  const status=dashboard?.elections_par_statut??{};
  const drafts=elections.filter(e=>e.statut==="brouillon");
  const open=elections.filter(e=>e.statut==="ouverte");
  const published=elections.filter(e=>e.statut==="publiee");
  const counts=role==="comite"
    ? [["Mes scrutins",elections.length,"dans mon périmètre"],["À préparer",drafts.length,"brouillon(s) à compléter"],["En direct",open.length,"vote(s) ouvert(s)"],["Publiés",published.length,"résultat(s) officiel(s)"]]
    : role==="auditeur"
      ? [["Scrutins observés",elections.length,"dans votre périmètre"],["En direct",open.length,"scrutin(s) ouverts"],["À contrôler",elections.filter(e=>e.statut==="close"||e.statut==="depouillee").length,"dossier(s) clôturé(s)"],["Traces disponibles",auditEntries,"événement(s) consultable(s)"]]
    : [["Étudiants actifs",dashboard?.etudiants_actifs??students.filter(s=>s.actif).length,"comptes électeurs"],["Commissions",dashboard?.comites_actifs??committees.filter(c=>c.actif).length,"organes actifs"],["Votes en cours",status.ouverte??open.length,"scrutin(s) actif(s)"],["Résultats publiés",status.publiee??published.length,"résultat(s) officiel(s)"]];

  let action={title:"Préparer le prochain scrutin",copy:"Créez un dossier, définissez le calendrier et choisissez les règles du vote.",button:"Ouvrir les scrutins",tab:"elections",tag:"Prochaine étape"};
  if(role==="admin"&&committees.length===0) action={title:"Créer les commissions électorales",copy:"Commencez par COMIAI et COMEL, puis attribuez à chacune ses comptes de personnel.",button:"Gérer les commissions",tab:"comites",tag:"À configurer"};
  else if(role==="admin"&&staff.length===0) action={title:"Attribuer les rôles au personnel",copy:"Les responsables de commission pourront préparer leurs propres scrutins et candidatures.",button:"Créer des comptes",tab:"personnel",tag:"À configurer"};
  else if(role==="admin"&&students.length===0) action={title:"Importer les électeurs",copy:"Chargez la liste officielle des étudiants afin de préparer l’éligibilité au scrutin.",button:"Gérer les étudiants",tab:"etudiants",tag:"À configurer"};
  else if(role==="admin"&&drafts.length>0) action={title:"Vérifier les scrutins en préparation",copy:"Contrôlez les candidatures, les dates et le mode de vote avant l’ouverture.",button:"Revoir les scrutins",tab:"elections",tag:"À vérifier"};
  else if(role==="comite"&&drafts.length>0&&["responsable","gestionnaire_candidatures"].includes(permission??"")) action={title:"Compléter les candidatures",copy:"Classez les listes et les candidats, ajoutez leurs présentations puis vérifiez le dossier avant l’ouverture.",button:"Gérer les candidatures",tab:"candidatures",tag:"Votre prochaine action"};
  else if(role==="comite"&&open.length>0&&["responsable","superviseur","secretaire"].includes(permission??"")) action={title:"Suivre le scrutin en cours",copy:"Vérifiez le calendrier et, en présentiel, confirmez les électeurs après contrôle.",button:"Ouvrir le suivi",tab:"elections",tag:"Scrutin en cours"};
  else if(role==="comite"&&permission==="gestionnaire_candidatures") action={title:"Aucune candidature à compléter",copy:"Les candidatures sont modifiables pendant la préparation. Contactez le responsable si aucun brouillon ne vous est attribué.",button:"Voir les scrutins",tab:"elections",tag:"Espace candidatures"};
  else if(role==="auditeur") action={title:"Vérifier la traçabilité",copy:"Consultez les événements enregistrés et vérifiez la continuité de la chaîne d’audit.",button:"Ouvrir le journal",tab:"audit",tag:"Contrôle indépendant"};

  const roleCopy=role==="admin"
    ? "Pilotez les commissions, les comptes et la préparation des scrutins de l’établissement."
    : role==="comite"
      ? "Voici les prochaines étapes et les scrutins de votre commission — sans accès aux autres périmètres."
      : "Consultez les traces et vérifiez l’intégrité des opérations autorisées.";

  return <div className="operations-overview">
    <section className="operations-welcome">
      <div className="operations-welcome-copy">
        <span className="operations-eyebrow"><i/> VOTRE ESPACE DE TRAVAIL</span>
        <h2>Bonjour, {name}.</h2>
        <p>{roleCopy}</p>
        <span className="operations-welcome-date">{new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long",timeZone:"Africa/Douala"}).format(new Date())} · Yaoundé</span>
      </div>
      <div className="operations-welcome-motif" aria-hidden="true"><span>AV</span><i>✳</i><small>IAI<br/>CAMEROUN</small></div>
    </section>

    <section className="operations-next-step">
      <div className="operations-next-index"><span>01</span><i>↗</i></div>
      <div className="operations-next-copy"><span className="operations-eyebrow">{action.tag}</span><h3>{action.title}</h3><p>{action.copy}</p></div>
      <button type="button" className="operations-primary" onClick={()=>onNavigate(action.tab)}>{action.button}<span aria-hidden="true">→</span></button>
    </section>

    <section className="operations-metrics" aria-label="Résumé de l’activité">
      {counts.map(([label,value,suffix],i)=><article key={String(label)} className={`operations-metric metric-accent-${i+1}`} style={{animationDelay:`${i*70}ms`}}><span className="operations-metric-index">0{i+1}</span><strong>{value}</strong><div><b>{label}</b><small>{suffix}</small></div><i aria-hidden="true">{["◌","✳","↗","✓"][i]}</i></article>)}
    </section>

    <section className="operations-card operations-cycle">
      <div className="operations-card-head"><div><span>De la préparation à la publication</span><h2>Le cycle électoral</h2></div><button className="operations-text-action" type="button" onClick={()=>onNavigate("elections")}>Tous les scrutins <span aria-hidden="true">→</span></button></div>
      <div className="operations-cycle-steps">
        {[["01","Préparer",drafts.length,"configuration & candidatures","brouillon"],["02","Voter",open.length,"scrutin(s) en cours","ouverte"],["03","Dépouiller",elections.filter(e=>e.statut==="close"||e.statut==="depouillee").length,"à traiter après clôture","depouillee"],["04","Publier",published.length,"résultat(s) officiel(s)","publiee"]].map(([number,label,value,caption,statusKey])=><button type="button" className={`operations-cycle-step state-${statusKey}`} key={String(number)} onClick={()=>onNavigate("elections")}><span className="operations-cycle-number">{number}</span><strong>{value}</strong><b>{label}</b><small>{caption}</small></button>)}
      </div>
    </section>

    <section className="operations-card">
      <div className="operations-card-head"><div><span>Derniers dossiers</span><h2>Activité des scrutins</h2></div></div>
      {elections.length>0?<><div className="election-list-head"><span>Scrutin</span><span>Mode</span><span>État</span><span>Clôture</span><span/></div>{elections.slice(0,6).map(e=><div className="election-list-row" key={e.id}><strong>{e.nom}</strong><span className="mode">{e.mode_vote==="presentiel"?"Présentiel":"À distance"}</span><Status value={e.statut}/><time>{formatDate(e.fermeture)}</time><button type="button" onClick={()=>onNavigate("elections")} aria-label={`Ouvrir le suivi de ${e.nom}`}>↗</button></div>)}</>:<Empty text="Aucun scrutin n’est attribué à votre espace. Utilisez l’action recommandée pour commencer."/>}
    </section>
  </div>
}

function CommitteeMandate({committee,permission,onCreateElection}:{committee:Committee|null;permission:string|null;onCreateElection:()=>void}){
  if(!committee) return <section className="operations-card"><Empty text="Aucun comité n’est associé à votre compte. Demandez à l’administration de vous rattacher à votre commission."/></section>;
  const mission=committeeMission(committee.nom);
  const responsibilities={
    responsable:"Créer les scrutins de la commission, suivre leur préparation et ouvrir le vote.",
    gestionnaire_candidatures:"Ajouter et mettre à jour les listes, candidats et programmes des scrutins en brouillon.",
    secretaire:"Suivre les scrutins et participer à leur clôture selon les règles de la commission.",
    superviseur:"Superviser les opérations de présence et la clôture des scrutins attribués.",
    observateur:"Consulter les scrutins et leur état sans modifier les candidatures.",
  } as Record<string,string>;
  return <section className="operations-card committee-mandate">
    <div className="mandate-hero"><span className="operations-eyebrow">Commission électorale · Votre périmètre</span><h2>{committee.nom}</h2><p>{committee.description||mission.description}</p><span className="mandate-status">{committee.actif?"Commission active":"Commission inactive"}</span></div>
    <div className="mandate-details">
      <article><span>Mission principale</span><h3>{mission.title}</h3><p>{mission.description}</p></article>
      <article><span>Votre responsabilité</span><h3>{permission?.replaceAll("_"," ")||"Membre de commission"}</h3><p>{responsibilities[permission??""]??"Votre compte consulte uniquement les scrutins attribués à votre commission."}</p></article>
    </div>
    <div className="mandate-footer"><p>Vos scrutins restent isolés de ceux des autres commissions. Les résultats restent masqués avant la clôture du scrutin.</p>{permission==="responsable"&&<button className="operations-primary" onClick={onCreateElection}>Préparer un scrutin</button>}</div>
  </section>;
}

function Status({value}:{value:string}){return <span className={`operation-status ${value}`}>{statusLabel(value)}</span>}

function Elections({role,elections,committees,reload,notify,committeeId,committeeName,permission}:{role:string;elections:Election[];committees:Committee[];reload:()=>Promise<void>;notify:(v:string)=>void;committeeId:string|null;committeeName:string;permission:string|null}){
  const [selected,setSelected]=useState<Election|null>(null); const [create,setCreate]=useState(false); const [editing,setEditing]=useState<Election|null>(null);
  const action=async(election:Election,kind:"open"|"close")=>{try{await api(`/elections/${election.id}/${kind}`,{method:"POST"});notify(kind=== "open"?"Scrutin ouvert":"Scrutin clôturé — les dépouillements peuvent commencer");await reload()}catch(e){notify(e instanceof Error?e.message:"Opération impossible")}};
  const canCreate=role==="admin"||(role==="comite"&&permission==="responsable");
  const canClose=role==="admin"||(role==="comite"&&["responsable","secretaire","superviseur"].includes(permission??""));
  return <section className="operations-card"><div className="operations-card-head"><div><span>{role=== "auditeur"?"Consultation indépendante":role==="comite"?committeeName:"Cycle électoral"}</span><h2>{role=== "auditeur"?"Scrutins observés":role==="comite"?"Scrutins de ma commission":"Gestion des scrutins"}</h2></div>{canCreate&&<button className="operations-primary" onClick={()=>setCreate(!create)}>+ Préparer un scrutin</button>}</div>
    {role==="comite"&&permission!=="responsable"&&<div className="mandate-note">La création d’un scrutin est réservée au responsable de votre commission. Vous pouvez toutefois intervenir sur les candidatures selon la permission de votre compte.</div>}
    {(create||editing)&&<ElectionCreate key={editing?.id??"new"} committees={committees} role={role} committeeId={committeeId} committeeName={committeeName} election={editing??undefined} close={()=>{setCreate(false);setEditing(null)}} reload={reload} notify={notify}/>}
    <div className="scrutin-grid">{elections.map(e=><article className="scrutin-card" key={e.id}><div className="scrutin-card-head"><Status value={e.statut}/><span className={`mode-badge ${e.mode_vote}`}>{e.mode_vote=== "presentiel"?"Présentiel":"À distance"}</span></div><h3>{e.nom}</h3><p>{e.description||"Aucune description"}</p><div className="scrutin-meta"><div><span>Ouverture</span><strong>{formatDate(e.ouverture)}</strong></div><div><span>Clôture</span><strong>{formatDate(e.fermeture)}</strong></div></div><div className="scrutin-actions"><button onClick={()=>setSelected(e)}>Ouvrir le dossier</button>{canCreate&&e.statut==="brouillon"&&<button onClick={()=>{setEditing(e);setCreate(false)}}>Modifier le brouillon</button>}{canCreate&&e.statut==="brouillon"&&<button className="action-primary" onClick={()=>action(e,"open")}>Ouvrir le vote</button>}{canClose&&e.statut=== "ouverte"&&<button className="action-danger" onClick={()=>action(e,"close")}>Clôturer</button>}</div></article>)}</div>{!elections.length&&<Empty text={role==="comite"?"Votre commission n’a pas encore préparé de scrutin.":"Aucun scrutin disponible."}/>}
    {selected&&<ElectionDossier election={selected} role={role} permission={permission} close={()=>setSelected(null)} reload={reload} notify={notify}/>}
  </section>
}

function ElectionCreate({committees,role,committeeId,committeeName,election,close,reload,notify}:{committees:Committee[];role:string;committeeId:string|null;committeeName:string;election?:Election;close:()=>void;reload:()=>Promise<void>;notify:(v:string)=>void}){
  const [busy,setBusy]=useState(false);
  const mission=committeeMission(committeeName);
  const submit=async(ev:FormEvent<HTMLFormElement>)=>{ev.preventDefault();if(role==="comite"&&!committeeId){notify("Votre compte n’est associé à aucune commission");return}const f=new FormData(ev.currentTarget);const payload={nom:String(f.get("nom")),description:String(f.get("description")||"")||null,type:String(f.get("type")),committee_id:role==="comite"?committeeId:String(f.get("committee_id")),ouverture:new Date(String(f.get("ouverture"))).toISOString(),fermeture:new Date(String(f.get("fermeture"))).toISOString(),classe_cible:String(f.get("classe_cible")||"")||null,max_choix:Number(f.get("max_choix")),vote_blanc:f.get("vote_blanc")=== "on",mode_vote:String(f.get("mode_vote"))};setBusy(true);try{await api(election?`/elections/${election.id}`:"/elections",{method:election?"PATCH":"POST",body:payload});notify(election?"Brouillon mis à jour":"Scrutin créé en brouillon");close();await reload()}catch(e){notify(e instanceof Error?e.message:"Enregistrement impossible")}finally{setBusy(false)}};
  const name=committeeName.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase();
  const typeLabel=name.includes("COMEL");
  return <form className="operations-form create-election" onSubmit={submit}><div className="form-section-title"><span>{election?"Modifier le brouillon":"Configuration du scrutin"}</span><button type="button" onClick={close}>Fermer</button></div>{role==="comite"&&<div className="committee-election-guidance"><strong>{committeeName} · {mission.title}</strong><span>{mission.electionHint}</span></div>}<label>Nom du scrutin<input name="nom" required minLength={3} defaultValue={election?.nom??""} placeholder={name.includes("COMIAI")?"Ex. Élection Miss et Mister IAI 2027":name.includes("COMEL")?"Ex. Élection des délégués de classe 2027":"Ex. Élection du bureau des étudiants 2027"}/></label><label>Description<textarea name="description" rows={3} defaultValue={election?.description??""} placeholder="Objet officiel du scrutin et règles applicables"/></label><label>Format du scrutin<select name="type" defaultValue={election?.type??mission.defaultType}><option value="liste">{typeLabel?"Bureau étudiant · listes":"Élection sur liste"}</option><option value="individuel">{name.includes("COMIAI")?"Miss / Mister · candidats individuels":typeLabel?"Délégués · candidats individuels":"Élection individuelle"}</option><option value="referendum">Référendum</option></select></label>{role==="admin"&&<label>Commission responsable<select name="committee_id" required defaultValue={election?.committee_id??""}><option value="" disabled>Choisir une commission</option>{committees.map(c=><option value={c.id} key={c.id}>{c.nom}</option>)}</select></label>}{role==="comite"&&<label>Commission responsable<input value={committeeName} readOnly aria-readonly="true"/></label>}<label>Mode de vote<select name="mode_vote" defaultValue={election?.mode_vote??"presentiel"}><option value="presentiel">Présentiel</option><option value="distance">À distance</option></select></label><label>Classe ciblée<input name="classe_cible" defaultValue={election?.classe_cible??""} placeholder="Toutes les classes si vide"/></label><label>Ouverture<input name="ouverture" type="datetime-local" required defaultValue={election?dateTimeLocal(election.ouverture):""}/></label><label>Clôture<input name="fermeture" type="datetime-local" required defaultValue={election?dateTimeLocal(election.fermeture):""}/></label><label>Nombre maximum de choix<input name="max_choix" type="number" min="1" defaultValue={election?.max_choix??1}/></label><label className="check-field"><input name="vote_blanc" type="checkbox" defaultChecked={election?.vote_blanc??false}/> Autoriser le vote blanc</label><button className="operations-primary" disabled={busy}>{busy?"Enregistrement…":election?"Enregistrer les modifications":"Créer le brouillon"}</button></form>
}

function ElectionDossier({election,role,permission,close,reload,notify}:{election:Election;role:string;permission:string|null;close:()=>void;reload:()=>Promise<void>;notify:(v:string)=>void}){
  const [tab,setTab]=useState<"choix"|"participation"|"resultats"|"presence">("choix"); const [candidates,setCandidates]=useState<Candidate[]>([]); const [participation,setParticipation]=useState<Participation|null>(null); const [result,setResult]=useState<Result|null>(null); const [pcode,setPcode]=useState(""); const [pmat,setPmat]=useState("");
  const confirmPresence=async()=>{const code=pcode.trim().toUpperCase();const mat=pmat.trim();if(!code&&!mat){notify("Saisissez un code ou un matricule");return}try{const r=await api<{message:string}>("/presence/confirm",{method:"POST",body:code?{code}:{election_id:election.id,matricule:mat}});notify(r.message);setPcode("");setPmat("")}catch(e){notify(e instanceof Error?e.message:"Présence impossible")}};
  const closed=["close","depouillee","publiee"].includes(election.statut); const depouilled=["depouillee","publiee"].includes(election.statut);
  const loadCandidates=async()=>{try{const items=await api<Candidate[]>(`/elections/${election.id}/candidates`);setCandidates(items.sort((left,right)=>(left.numero??Number.MAX_SAFE_INTEGER)-(right.numero??Number.MAX_SAFE_INTEGER)||left.libelle.localeCompare(right.libelle,"fr")))}catch(e){notify(e instanceof Error?e.message:"Impossible de charger les candidatures")}};
  useEffect(()=>{void loadCandidates()},[election.id]);
  const loadParticipation=async()=>{setTab("participation");try{setParticipation(await api<Participation>(`/results/${election.id}/participation`))}catch(e){notify(e instanceof Error?e.message:"Information indisponible avant clôture")}};
  const loadResult=async()=>{setTab("resultats");try{setResult(await api<Result>(`/results/${election.id}/report`))}catch(e){notify(e instanceof Error?e.message:"Dépouille non encore disponible")}};
  const add=async(ev:FormEvent<HTMLFormElement>)=>{ev.preventDefault();const form=ev.currentTarget;const f=new FormData(form);try{const created=await api<Candidate>(`/elections/${election.id}/candidates`,{method:"POST",body:{libelle:String(f.get("libelle")),candidat_nom:String(f.get("candidat_nom")||"")||null,slogan:String(f.get("slogan")||"")||null,programme:String(f.get("programme")||"")||null,numero:f.get("numero")?Number(f.get("numero")):null}});const photo=f.get("photo");if(photo instanceof File&&photo.size>0){const image=new FormData();image.append("file",photo);try{await api(`/elections/${election.id}/candidates/${created.id}/image/photo`,{method:"POST",body:image})}catch(e){form.reset();await loadCandidates();notify(`Candidature enregistrée, mais photo non envoyée : ${e instanceof Error?e.message:"vérifiez le fichier"}`);return}}form.reset();await loadCandidates();notify(election.type==="liste"?"Liste enregistrée":"Candidature enregistrée")}catch(e){notify(e instanceof Error?e.message:"Enregistrement impossible")}};
  const removeCandidate=async(candidate:Candidate)=>{if(!window.confirm(`Retirer ${candidate.libelle} de ce scrutin ?`))return;try{await api(`/elections/${election.id}/candidates/${candidate.id}`,{method:"DELETE"});await loadCandidates();notify("Candidature retirée") }catch(e){notify(e instanceof Error?e.message:"Suppression impossible")}};
  const tally=async()=>{try{const r=await api<Result>(`/results/${election.id}/tally`,{method:"POST"});setResult(r);await reload();notify("Dépouillement effectué et vérifié") }catch(e){notify(e instanceof Error?e.message:"Dépouillement impossible")}};
  const publish=async()=>{try{await api<Result>(`/results/${election.id}/publish`,{method:"POST"});await reload();await loadResult();notify("Résultats publiés officiellement") }catch(e){notify(e instanceof Error?e.message:"Publication impossible")}};
  const download=async()=>{const s=loadSession();if(!s)return;const r=await fetch(`http://${window.location.hostname}:8000/results/${election.id}/pv`,{headers:{Authorization:"Bearer "+s.token}});if(!r.ok){notify("PV indisponible");return}const blob=await r.blob();const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`PV_${election.id}.pdf`;a.click();URL.revokeObjectURL(url)};
  const canManageCandidates=role==="admin"||(role==="comite"&&["responsable","gestionnaire_candidatures"].includes(permission??""));
  const canManagePresence=role==="admin"||(role==="comite"&&["responsable","secretaire","superviseur"].includes(permission??""));
  return <div className="operations-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><div className="election-dossier"><header><div><span className="operations-kicker">Dossier électoral</span><h2>{election.nom}</h2><div className="dossier-tags"><Status value={election.statut}/><span className="mode-badge">{election.mode_vote=== "presentiel"?"Vote présentiel":"Vote à distance"}</span><span>{election.type}</span></div></div><button onClick={close}>Fermer</button></header><div className="dossier-tabs"><button className={tab=== "choix"?"active":""} onClick={()=>setTab("choix")}>Candidatures</button>{closed&&<button className={tab=== "participation"?"active":""} onClick={loadParticipation}>Participation</button>}{depouilled&&<button className={tab=== "resultats"?"active":""} onClick={loadResult}>Résultats</button>}{election.mode_vote==="presentiel"&&election.statut==="ouverte"&&canManagePresence&&<button className={tab==="presence"?"active":""} onClick={()=>setTab("presence")}>Présence</button>}</div>
    {!closed&&<div className="confidentiality"><strong>Confidentialité active</strong><p>La participation, les tendances et les résultats restent masqués jusqu’à la clôture officielle du scrutin.</p></div>}
    {tab=== "choix"&&<div className="dossier-content">{canManageCandidates&&election.statut=== "brouillon"&&<form className="candidate-form" onSubmit={add}><div><label>{election.type==="liste"?"Nom de la liste":"Nom du candidat ou du choix"}<input name="libelle" required placeholder={election.type==="liste"?"Ex. Liste Espoir":"Nom officiel"}/></label><label>{election.type==="liste"?"Tête de liste":"Classe ou précision"}<input name="candidat_nom" placeholder={election.type==="liste"?"Nom du responsable":"Ex. Délégué L2"}/></label><label>Numéro<input name="numero" type="number" min="1"/></label></div><label>Slogan<input name="slogan" placeholder="Slogan ou devise"/></label><label>Programme / présentation<textarea name="programme" rows={3} placeholder="Présentation et engagements officiels"/></label><label>Photo officielle<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"/></label><button className="operations-primary">Enregistrer {election.type==="liste"?"la liste":"la candidature"}</button></form>}{role==="comite"&&!canManageCandidates&&election.statut==="brouillon"&&<div className="mandate-note">La gestion des listes et candidatures est réservée au responsable ou au gestionnaire des candidatures de cette commission.</div>}<div className="candidate-grid">{candidates.map(c=><article key={c.id}>{assetUrl(c.photo_url)&&<img className="candidate-portrait" src={assetUrl(c.photo_url)??undefined} alt={`Photo de ${c.libelle}`}/>}<span>N° {c.numero??"—"}</span><h3>{c.libelle}</h3>{c.candidat_nom&&<p>{c.candidat_nom}</p>}{c.slogan&&<em>{c.slogan}</em>}{canManageCandidates&&election.statut=== "brouillon"&&<button className="candidate-remove" type="button" onClick={()=>removeCandidate(c)}>Retirer</button>}</article>)}</div>{!candidates.length&&<Empty text="Aucune liste ou candidature enregistrée pour ce scrutin."/>}</div>}
    {tab==="presence"&&<form className="operations-form inline-form" onSubmit={e=>{e.preventDefault();void confirmPresence()}}><p>Le code affiché par l’étudiant n’est pas un bulletin. Il ouvre une autorisation de 15 minutes, consommée au moment du vote. En cas de panne du téléphone, saisissez le matricule après vérification d’identité.</p><label>Code à 8 caractères<input value={pcode} onChange={e=>setPcode(e.target.value.toUpperCase())} maxLength={8} autoComplete="off"/></label><label>Matricule de secours<input value={pmat} onChange={e=>setPmat(e.target.value)}/></label><button className="operations-primary" type="submit">Confirmer la présence</button></form>}
    {tab=== "participation"&&participation&&<ParticipationView value={participation}/>} 
    {tab=== "resultats"&&<div className="dossier-content">{result?<ResultView value={result}/>:<Empty text="Chargez les résultats avec l’action prévue."/>}{role=== "admin"&&<div className="dossier-actions">{["close","depouillee"].includes(election.statut)&&<button className="operations-primary" onClick={tally}>Effectuer le dépouillement</button>}{election.statut=== "depouillee"&&<button className="operations-primary" onClick={publish}>Publier officiellement</button>}{depouilled&&<button className="operations-secondary" onClick={download}>Télécharger le procès-verbal</button>}</div>}</div>} 
  </div></div>
}

function ParticipationView({value}:{value:Participation}){return <div className="participation-view"><div className="participation-head"><article><span>Éligibles</span><strong>{value.eligibles}</strong></article><article><span>Ont voté</span><strong>{value.votants}</strong></article><article><span>N’ont pas voté</span><strong>{value.restants}</strong></article><article><span>Taux</span><strong>{value.taux}%</strong></article></div><section><h3>Participation par classe</h3>{value.par_classe.map(v=><div className="class-participation" key={v.classe||"Sans classe"}><div><strong>{v.classe||"Sans classe"}</strong><span>{v.ont_vote} sur {v.eligibles} votants</span></div><div className="progress"><i style={{width:`${v.eligibles?v.ont_vote/v.eligibles*100:0}%`}}/></div></div>)}</section></div>}

function ResultView({value}:{value:Result}){
  const max=Math.max(0,...value.resultats.map(result=>result.voix));
  const leaders=value.resultats.filter(result=>max>0&&result.voix===max);
  const published=value.statut==="publiee";
  return <div className="result-view">
    <div className={`operations-winner${value.egalite_en_tete?" is-tied":""}`}>
      <span className="operations-eyebrow">{published?"Résultat officiel":"Dépouillement · non publié"}</span>
      <strong>{leaders.length?leaders.map(result=>result.libelle).join(" · "):"Aucun suffrage exprimé"}</strong>
      <span>{leaders.length?`${value.egalite_en_tete?"Égalité en tête · ":""}${leaders[0].voix} voix · ${leaders[0].pourcentage}%`: "Aucun candidat déclaré en tête"}</span>
      {!published&&<small>Ce résultat reste confidentiel jusqu’à sa publication officielle.</small>}
    </div>
    <div className="result-summary"><article><span>Suffrages exprimés</span><strong>{value.exprimes}</strong></article><article><span>Bulletins blancs</span><strong>{value.blancs}</strong></article><article><span>Votants</span><strong>{value.votants}</strong></article><article className={value.integrite_ok?"valid":"invalid"}><span>Intégrité</span><strong>{value.integrite_ok?"Conforme":"Anomalie"}</strong></article></div>
    <section><h3>Classement du dépouillement</h3>{value.resultats.map((result,index)=>{const lead=max>0&&result.voix===max;return <div className={`result-row${lead?" is-leading":""}`} key={result.candidate_id}><div><strong>{String(index+1).padStart(2,"0")} · {result.libelle}</strong><span>{result.voix} voix · {result.pourcentage}%{lead?value.egalite_en_tete?" · à égalité":" · en tête":""}</span></div><div className="progress"><i style={{width:`${max?result.voix/max*100:0}%`}}/></div></div>})}{!value.resultats.length&&<Empty text="Aucun choix n’est enregistré dans ce scrutin."/>}</section>
    {value.egalite_en_tete&&<div className="operations-alert">Égalité en tête : une procédure de départage doit être appliquée conformément aux règles électorales avant toute proclamation.</div>}
    {value.anomalies.length>0&&<div className="operations-alert danger">Anomalies détectées : {value.anomalies.join(" · ")}</div>}
  </div>
}

function Students({students,reload,notify}:{students:Student[];reload:()=>Promise<void>;notify:(v:string)=>void}){
  const [q,setQ]=useState("");
  const [open,setOpen]=useState(false);
  const [editing,setEditing]=useState<Student|null>(null);
  const [busy,setBusy]=useState(false);
  const filtered=students.filter(student=>`${student.matricule} ${student.nom} ${student.prenom}`.toLowerCase().includes(q.toLowerCase()));
  const toggle=async(student:Student)=>{
    try{
      await api(`/students/${student.id}`,{method:"PATCH",body:{actif:!student.actif}});
      notify(student.actif?"Compte étudiant désactivé":"Compte étudiant activé");
      await reload();
    }catch(error){notify(error instanceof Error?error.message:"Modification impossible")}
  };
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const body:{
      matricule?:string;
      nom:string;
      prenom:string;
      classe:string|null;
      filiere:string|null;
      email:string|null;
      telephone:string|null;
      password?:string;
    }={
      nom:String(form.get("nom")).trim(),
      prenom:String(form.get("prenom")).trim(),
      classe:String(form.get("classe")||"").trim()||null,
      filiere:String(form.get("filiere")||"").trim()||null,
      email:String(form.get("email")||"").trim()||null,
      telephone:String(form.get("telephone")||"").trim()||null,
    };
    if(!editing)body.matricule=String(form.get("matricule")).trim();
    const password=String(form.get("password")||"");
    if(password)body.password=password;
    setBusy(true);
    try{
      if(editing)await api(`/students/${editing.id}`,{method:"PATCH",body});
      else await api("/students",{method:"POST",body});
      notify(editing?"Compte étudiant mis à jour":"Étudiant créé");
      setOpen(false);
      setEditing(null);
      await reload();
    }catch(error){notify(error instanceof Error?error.message:"Enregistrement impossible")}
    finally{setBusy(false)}
  };
  return <section className="operations-card">
    <div className="operations-card-head">
      <div><span>Répertoire officiel</span><h2>Étudiants inscrits</h2></div>
      <div className="head-actions">
        <input className="operations-search" value={q} onChange={event=>setQ(event.target.value)} placeholder="Rechercher un étudiant"/>
        <button className="operations-secondary" type="button" onClick={()=>void downloadAuth("/students/import/modele","modele_etudiants.xlsx",notify)}>Modèle</button>
        <label className="operations-primary file-btn">Importer<input type="file" accept=".csv,.xlsx" hidden onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(file)void importStudents(file,reload,notify)}}/></label>
        <button className="operations-primary" type="button" onClick={()=>{setEditing(null);setOpen(true)}}>+ Ajouter</button>
      </div>
    </div>
    {open&&<form className="operations-form student-form" onSubmit={submit}>
      <div className="account-form-heading">
        <strong>{editing?"Modifier le compte étudiant":"Créer un compte étudiant"}</strong>
        <button type="button" className="operations-secondary" onClick={()=>{setOpen(false);setEditing(null)}}>Annuler</button>
      </div>
      <label>Matricule<input name="matricule" required disabled={Boolean(editing)} defaultValue={editing?.matricule??""}/></label>
      <label>Nom<input name="nom" minLength={2} maxLength={100} required defaultValue={editing?.nom??""}/></label>
      <label>Prénom<input name="prenom" minLength={2} maxLength={100} required defaultValue={editing?.prenom??""}/></label>
      <label>Classe<input name="classe" maxLength={50} placeholder="Ex. L2" defaultValue={editing?.classe??""}/></label>
      <label>Filière<input name="filiere" maxLength={100} defaultValue={editing?.filiere??""}/></label>
      <label>Email<input name="email" type="email" defaultValue={editing?.email??""}/></label>
      <label>Téléphone<input name="telephone" maxLength={30} defaultValue={editing?.telephone??""}/></label>
      <label>{editing?"Réinitialiser le mot de passe · facultatif":"Mot de passe temporaire"}
        <input name="password" type="password" minLength={12} maxLength={128} required={!editing} autoComplete="new-password"/>
      </label>
      <button className="operations-primary" disabled={busy}>{busy?"Enregistrement…":editing?"Enregistrer les modifications":"Créer le compte"}</button>
    </form>}
    <div className="operations-table"><table><thead><tr><th>Matricule</th><th>Étudiant</th><th>Classe</th><th>Filière</th><th>Statut</th><th>Actions</th></tr></thead>
      <tbody>{filtered.map(student=><tr key={student.id}>
        <td><b>{student.matricule}</b></td><td>{student.nom} {student.prenom}</td><td>{student.classe||"—"}</td><td>{student.filiere||"—"}</td>
        <td><span className={`operation-status ${student.actif?"ouverte":"brouillon"}`}>{student.actif?"Actif":"Inactif"}</span></td>
        <td className="staff-actions"><button className="table-action" type="button" onClick={()=>{setEditing(student);setOpen(true)}}>Modifier</button><button className="table-action" type="button" onClick={()=>void toggle(student)}>{student.actif?"Désactiver":"Activer"}</button></td>
      </tr>)}</tbody></table>{!filtered.length&&<Empty text="Aucun étudiant ne correspond à cette recherche."/>}</div>
  </section>
}

function Committees({committees,reload,notify,role}:{committees:Committee[];reload:()=>Promise<void>;notify:(v:string)=>void;role:string}){
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [logoBusy,setLogoBusy]=useState<string|null>(null);
  const [logoFile,setLogoFile]=useState<File|null>(null);
  const [logoPreview,setLogoPreview]=useState<string|null>(null);
  const canCreate=role==="admin";

  useEffect(()=>{
    if(!logoFile){setLogoPreview(null);return}
    const preview=URL.createObjectURL(logoFile);
    setLogoPreview(preview);
    return ()=>URL.revokeObjectURL(preview);
  },[logoFile]);

  const uploadLogo=async(committeeId:string,file:File)=>{
    const body=new FormData();
    body.append("file",file);
    setLogoBusy(committeeId);
    try{
      await api<Committee>(`/committees/${committeeId}/logo`,{method:"POST",body});
      notify("Logo du comité mis à jour");
      await reload();
    }catch(e){notify(e instanceof Error?e.message:"Téléversement du logo impossible")}
    finally{setLogoBusy(null)}
  };

  const removeLogo=async(committee:Committee)=>{
    if(!window.confirm(`Retirer le logo de ${committee.nom} ?`)) return;
    setLogoBusy(committee.id);
    try{
      await api(`/committees/${committee.id}/logo`,{method:"DELETE"});
      notify("Logo retiré");
      await reload();
    }catch(e){notify(e instanceof Error?e.message:"Suppression du logo impossible")}
    finally{setLogoBusy(null)}
  };

  const submit=async(ev:FormEvent<HTMLFormElement>)=>{
    ev.preventDefault();
    const form=ev.currentTarget;
    const fields=new FormData(form);
    setBusy(true);
    try{
      const committee=await api<Committee>("/committees",{method:"POST",body:{nom:String(fields.get("nom")).trim(),description:String(fields.get("description")||"").trim()||null}});
      const file=fields.get("logo");
      form.reset();
      setOpen(false);
      setLogoFile(null);
      if(file instanceof File&&file.size>0){
        const body=new FormData();
        body.append("file",file);
        try{
          await api<Committee>(`/committees/${committee.id}/logo`,{method:"POST",body});
        }catch(e){
          notify(`Comité créé, mais le logo n’a pas été enregistré : ${e instanceof Error?e.message:"téléversement impossible"}`);
          await reload();
          return;
        }
      }
      notify("Comité créé avec succès");
      await reload();
    }catch(e){notify(e instanceof Error?e.message:"Création impossible")}
    finally{setBusy(false)}
  };
  return <section className="operations-card committee-workspace">
    <div className="committee-intro">
      <div>
        <span className="operations-eyebrow">{role==="comite"?"Espace du comité":"Organisation électorale"}</span>
        <h2>Créer et organiser les comités</h2>
        <p>Enregistrez les comités nécessaires aux scrutins. Ils pourront ensuite être associés aux élections et aux membres du personnel.</p>
      </div>
      <div className="committee-total"><strong>{committees.length}</strong><span>comité{committees.length===1?"":"s"} enregistré{committees.length===1?"":"s"}</span></div>
    </div>
    <div className="committee-toolbar">
      <div><span>Répertoire électoral</span><h3>Comités disponibles</h3></div>
      {canCreate&&<button className="operations-primary" type="button" onClick={()=>{if(open)setLogoFile(null);setOpen(value=>!value)}}>{open?"Fermer le formulaire":"+ Créer un comité"}</button>}
    </div>
    {open&&<form className="operations-form committee-form" onSubmit={submit}>
      <label>Nom du comité<input name="nom" minLength={2} maxLength={100} required placeholder="Ex. Comité électoral central"/></label>
      <label>Description<textarea name="description" rows={3} placeholder="Mission ou périmètre du comité"/></label>
      <label className="committee-logo-field">Identité visuelle du comité
        <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>setLogoFile(event.target.files?.[0]??null)}/>
        <small>PNG, JPG ou WEBP · 5 Mo maximum · facultatif</small>
      </label>
      {logoPreview&&<div className="committee-logo-preview"><img src={logoPreview} alt="Aperçu du logo sélectionné"/></div>}
      <div className="committee-form-actions"><button className="operations-secondary" type="button" onClick={()=>{setOpen(false);setLogoFile(null)}}>Annuler</button><button className="operations-primary" disabled={busy}>{busy?"Création…":"Enregistrer le comité"}</button></div>
    </form>}
    <div className="committee-grid">{committees.map((committee,index)=><article className="committee-card" key={committee.id}>
      <div className="committee-card-top"><span className="committee-index">{String(index+1).padStart(2,"0")}</span><Status value={committee.actif?"ouverte":"brouillon"}/></div>
      <div className="committee-card-identity">
        <div className="committee-card-logo">
          {assetUrl(committee.logo_url)
            ? <img src={assetUrl(committee.logo_url)??""} alt={`Logo ${committee.nom}`}/>
            : <span aria-hidden="true">{committee.nom.split(/[\s-]+/).map(part=>part[0]).slice(0,2).join("").toUpperCase()}</span>}
        </div>
        <div><h3>{committee.nom}</h3><p>{committee.description||"Aucune description renseignée."}</p></div>
      </div>
      {canCreate&&<div className="committee-logo-actions">
        <label className="committee-logo-action" htmlFor={`committee-logo-${committee.id}`}>{logoBusy===committee.id?"Enregistrement…":committee.logo_url?"Remplacer le logo":"Ajouter un logo"}
          <input id={`committee-logo-${committee.id}`} type="file" accept="image/png,image/jpeg,image/webp" disabled={logoBusy===committee.id} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadLogo(committee.id,file);event.target.value=""}}/>
        </label>
        {committee.logo_url&&<button className="committee-logo-action is-remove" type="button" disabled={logoBusy===committee.id} onClick={()=>void removeLogo(committee)}>Retirer</button>}
      </div>}
    </article>)}</div>
    {!committees.length&&<Empty text="Aucun comité enregistré. Créez le premier comité pour organiser les prochains scrutins."/>}
  </section>
}

function Personnel({staff,committees,reload,notify}:{staff:Staff[];committees:Committee[];reload:()=>Promise<void>;notify:(v:string)=>void}){
  const [open,setOpen]=useState(false);
  const [editing,setEditing]=useState<Staff|null>(null);
  const [formRole,setFormRole]=useState("admin");
  const [busy,setBusy]=useState(false);

  const beginCreate=()=>{setEditing(null);setFormRole("admin");setOpen(true)};
  const beginEdit=(member:Staff)=>{setEditing(member);setFormRole(member.role);setOpen(true)};

  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const role=String(form.get("role"));
    const body:{
      email:string;
      nom:string;
      role:string;
      password?:string;
      committee_id?:string|null;
      permission?:string|null;
    }={
      email:String(form.get("email")).trim(),
      nom:String(form.get("nom")).trim(),
      role,
    };
    const password=String(form.get("password")??"");
    if(password)body.password=password;
    if(role==="comite"){
      body.committee_id=String(form.get("committee_id")??"");
      body.permission=String(form.get("permission")??"");
    }else if(editing){
      body.committee_id=null;
      body.permission=null;
    }

    setBusy(true);
    try{
      await api(editing?`/admin/users/${editing.id}`:"/admin/users",{
        method:editing?"PATCH":"POST",
        body,
      });
      notify(editing?"Compte mis à jour":"Compte personnel créé");
      setOpen(false);
      setEditing(null);
      await reload();
    }catch(error){notify(error instanceof Error?error.message:"Enregistrement impossible")}
    finally{setBusy(false)}
  };

  const toggle=async(member:Staff)=>{
    try{
      await api(`/admin/users/${member.id}`,{method:"PATCH",body:{actif:!member.actif}});
      notify(member.actif?"Compte désactivé":"Compte activé");
      await reload();
    }catch(error){notify(error instanceof Error?error.message:"Modification impossible")}
  };

  return <section className="operations-card">
    <div className="operations-card-head">
      <div><span>Accès et responsabilités</span><h2>Personnel</h2></div>
      <button className="operations-primary" type="button" onClick={beginCreate}>+ Nouveau compte</button>
    </div>
    {open&&<form className="operations-form staff-form" onSubmit={submit}>
      <div className="account-form-heading">
        <strong>{editing?"Modifier le compte":"Créer un compte personnel"}</strong>
        <button type="button" className="operations-secondary" onClick={()=>{setOpen(false);setEditing(null)}}>Annuler</button>
      </div>
      <label>Email<input name="email" type="email" required defaultValue={editing?.email??""}/></label>
      <label>Nom complet<input name="nom" minLength={2} maxLength={150} required defaultValue={editing?.nom??""}/></label>
      <label>{editing?"Nouveau mot de passe · facultatif":"Mot de passe initial"}
        <input name="password" type="password" minLength={10} maxLength={128} required={!editing} autoComplete="new-password"/>
      </label>
      <label>Rôle<select name="role" value={formRole} onChange={event=>setFormRole(event.target.value)}>
        <option value="admin">Administrateur</option><option value="comite">Membre de comité</option><option value="auditeur">Auditeur</option>
      </select></label>
      {formRole==="comite"&&<>
        <label>Commission<select name="committee_id" required defaultValue={editing?.committee_id??""}>
          <option value="" disabled>Sélectionner une commission</option>{committees.map(committee=><option value={committee.id} key={committee.id}>{committee.nom}</option>)}
        </select></label>
        <label>Responsabilité<select name="permission" required defaultValue={editing?.permission??"responsable"}>
          <option value="responsable">Responsable</option><option value="secretaire">Secrétaire</option><option value="gestionnaire_candidatures">Gestionnaire des candidatures</option><option value="superviseur">Superviseur</option><option value="observateur">Observateur</option>
        </select></label>
      </>}
      <button className="operations-primary" disabled={busy}>{busy?"Enregistrement…":editing?"Enregistrer les modifications":"Créer le compte"}</button>
    </form>}
    <div className="operations-table"><table><thead><tr><th>Nom</th><th>Email</th><th>Rôle</th><th>Commission</th><th>Responsabilité</th><th>Statut</th><th>Actions</th></tr></thead>
      <tbody>{staff.map(member=><tr key={member.id}>
        <td><b>{member.nom}</b></td><td>{member.email}</td><td>{member.role}</td>
        <td>{committees.find(committee=>committee.id===member.committee_id)?.nom??"—"}</td>
        <td>{member.permission?.replaceAll("_"," ")||"—"}</td>
        <td><span className={`operation-status ${member.actif?"ouverte":"brouillon"}`}>{member.actif?"Actif":"Inactif"}</span></td>
        <td className="staff-actions">
          <button className="table-action" type="button" onClick={()=>beginEdit(member)}>Modifier</button>
          <button className="table-action" type="button" onClick={()=>void toggle(member)}>{member.actif?"Désactiver":"Activer"}</button>
        </td>
      </tr>)}</tbody>
    </table></div>
  </section>
}

function CommitteeCandidatures({elections,permission,notify}:{elections:Election[];permission:string|null;notify:(v:string)=>void}){
  const [selected,setSelected]=useState<Election|null>(null);
  const drafts=elections.filter(election=>election.statut==="brouillon");
  const canEdit=permission==="responsable"||permission==="gestionnaire_candidatures";
  return <section className="operations-card">
    <div className="operations-card-head"><div><span>Préparation des bulletins</span><h2>Listes et candidatures</h2></div><span className="candidature-count">{drafts.length} dossier{drafts.length===1?"":"s"} à compléter</span></div>
    <p className="candidature-intro">Choisissez un scrutin en préparation pour organiser ses candidatures. Ajoutez les noms et numéros, puis complétez la présentation et le portrait officiel avant l’ouverture du vote.</p>
    {!canEdit&&<div className="mandate-note">La modification des choix est réservée au responsable ou au gestionnaire des candidatures de votre commission. Vous pouvez consulter les scrutins dans l’onglet « Mes scrutins ».</div>}
    <div className="candidature-list">{drafts.map(election=><button key={election.id} onClick={()=>canEdit&&setSelected(election)} disabled={!canEdit}><div><span>{election.type==="liste"?"Élection sur listes":election.type==="individuel"?"Candidats individuels":"Référendum"} · {statusLabel(election.statut)}</span><strong>{election.nom}</strong><small>{election.mode_vote==="presentiel"?"Vote présentiel":"Vote à distance"} · clôture {formatDate(election.fermeture)}</small></div><b>{canEdit?"Organiser les candidatures →":"Consultation uniquement"}</b></button>)}</div>
    {!drafts.length&&<Empty text="Aucun scrutin en préparation. Les candidatures sont modifiables uniquement avant l’ouverture du vote. Demandez au responsable de votre commission de préparer un dossier."/>}
    {selected&&<ElectionDossier election={selected} role="comite" permission={permission} close={()=>setSelected(null)} reload={async()=>{}} notify={notify}/>}
  </section>
}

function AuditView({entries,reload}:{entries:Audit[];reload:()=>Promise<void>}){const [verification,setVerification]=useState<string>("");const verify=async()=>{try{const r=await api<{valid:boolean;entries:string[]}>("/audit/verify");setVerification(r.valid?"Chaîne d’audit vérifiée":"Anomalie détectée dans la chaîne") }catch(e){setVerification(e instanceof Error?e.message:"Vérification impossible")}};return <section className="operations-card"><div className="operations-card-head"><div><span>Traçabilité cryptographique</span><h2>Journal d’audit</h2></div><button className="operations-secondary" onClick={verify}>Vérifier la chaîne</button></div>{verification&&<div className="audit-verification">{verification}</div>}<div className="audit-timeline">{entries.map(a=><article key={a.id}><div><strong>{a.action}</strong><time>{formatDate(a.date)}</time></div><dl>{Object.entries(a.details??{}).map(([k,v])=><div key={k}><dt>{k.replaceAll("_"," ")}</dt><dd>{String(v)}</dd></div>)}</dl><code>{a.hash.slice(0,24)}…</code></article>)}</div>{!entries.length&&<Empty text="Aucune trace enregistrée."/>}</section>}

function Empty({text}:{text:string}){return <div className="operations-empty">{text}</div>}
