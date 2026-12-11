import { REALM_SECTIONS } from '../../data/messages';

interface NavigationProps {
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  onReplayIntro: () => void;
}

export function Navigation({
  activeSection,
  onNavigate,
  onReplayIntro,
}: NavigationProps) {
  return (
    <nav className="universe-nav" aria-label="Dream realms">
      <button
        type="button"
        className="nav-brand"
        onClick={onReplayIntro}
        title="Replay dream introduction"
      >
        <span className="nav-star">♡</span>
        <span>Radhika</span>
      </button>

      <div className="nav-items">
        {REALM_SECTIONS.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-link-btn ${active ? 'is-active' : ''}`}
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'location' : undefined}
            >
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
