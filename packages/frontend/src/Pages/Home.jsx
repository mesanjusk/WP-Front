import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Home() {
  const { userName, userGroup } = useAuth();

  const cards = [
    {
      title: 'WhatsApp Cloud',
      description: 'Inbox, templates, bulk campaigns, auto-reply rules, and analytics.',
      to: '/whatsapp-cloud',
      cta: 'Open WhatsApp CRM',
    },
    {
      title: 'Flow Builder',
      description: 'Create and manage trigger-based WhatsApp automation journeys.',
      to: '/flow-builder',
      cta: 'Open Flow Builder',
    },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <p className="text-sm text-slate-500">Minimal MIS Workspace</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">Welcome, {userName || 'User'}</h1>
        <p className="mt-2 text-slate-600">
          This trimmed dashboard keeps only the mandatory modules: login/authentication, WhatsApp operations, and automation flows.
        </p>
        <div className="mt-4 inline-flex rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-slate-700">
          Role: {userGroup || 'Office'}
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        {cards.map((card) => (
          <article key={card.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold text-slate-900">{card.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{card.description}</p>
            <Link
              to={card.to}
              className="mt-5 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
            >
              {card.cta}
            </Link>
          </article>
        ))}
      </section>
    </div>
  );
}
