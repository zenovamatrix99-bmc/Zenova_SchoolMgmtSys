import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  GraduationCap,
  Menu,
  MessageSquareText,
  Search,
  Users,
  X,
} from 'lucide-react';
import './PublicLandingPage.css';

const navigation = [
  { label: 'Features', href: '#features' },
  { label: 'Modules', href: '#modules' },
  { label: 'Benefits', href: '#benefits' },
  { label: 'About', href: '#about' },
];

const modules = [
  {
    icon: Users,
    title: 'Student records',
    description: 'Keep admissions, profiles, enrollments, and family details organized in one place.',
    tone: 'green',
  },
  {
    icon: CalendarCheck2,
    title: 'Attendance',
    description: 'Record daily attendance and give staff a clear view of class participation.',
    tone: 'blue',
  },
  {
    icon: BookOpen,
    title: 'Teaching & learning',
    description: 'Bring classes, subjects, assignments, examinations, and results together.',
    tone: 'violet',
  },
  {
    icon: CreditCard,
    title: 'Fees & accounts',
    description: 'Track fee schedules, payments, and outstanding balances with less manual work.',
    tone: 'amber',
  },
  {
    icon: MessageSquareText,
    title: 'School communication',
    description: 'Share announcements and keep families informed about important updates.',
    tone: 'rose',
  },
  {
    icon: ClipboardCheck,
    title: 'Staff workflows',
    description: 'Give administrators and teachers role-based tools for their everyday work.',
    tone: 'teal',
  },
];

function DashboardPreview() {
  return (
    <div className="landing-preview-wrap" aria-label="Illustrative school dashboard preview">
      <div className="landing-orbit landing-orbit-one" />
      <div className="landing-orbit landing-orbit-two" />
      <div className="landing-preview">
        <aside className="preview-sidebar">
          <div className="preview-brand">
            <span className="preview-brand-mark"><GraduationCap size={19} /></span>
            <span>EduManage</span>
          </div>
          <div className="preview-school">GREEN VALLEY SCHOOL</div>
          <div className="preview-nav-item active"><BookOpen size={15} /> Overview</div>
          <div className="preview-nav-item"><Users size={15} /> Students</div>
          <div className="preview-nav-item"><CalendarCheck2 size={15} /> Attendance</div>
          <div className="preview-nav-item"><ClipboardCheck size={15} /> Academics</div>
          <div className="preview-nav-item"><CreditCard size={15} /> Fees</div>
          <div className="preview-nav-item"><MessageSquareText size={15} /> Messages</div>
          <div className="preview-profile">
            <span className="preview-avatar">AM</span>
            <span><strong>Alex Morgan</strong><small>Administrator</small></span>
          </div>
        </aside>

        <div className="preview-main">
          <div className="preview-topbar">
            <div>
              <span className="preview-overline">WEDNESDAY, MAY 21</span>
              <h2>School overview</h2>
            </div>
            <div className="preview-top-actions">
              <span className="preview-search"><Search size={14} /> Search</span>
              <span className="preview-top-avatar">A</span>
            </div>
          </div>

          <div className="preview-metrics">
            <div className="preview-metric">
              <span className="preview-metric-icon green"><Users size={16} /></span>
              <span className="preview-metric-label">Students</span>
              <strong>1,248</strong>
              <small>Across all classes</small>
            </div>
            <div className="preview-metric">
              <span className="preview-metric-icon violet"><GraduationCap size={16} /></span>
              <span className="preview-metric-label">Teachers</span>
              <strong>86</strong>
              <small>Teaching staff</small>
            </div>
            <div className="preview-metric">
              <span className="preview-metric-icon blue"><CalendarCheck2 size={16} /></span>
              <span className="preview-metric-label">Attendance</span>
              <strong>94.8%</strong>
              <small>This week</small>
            </div>
          </div>

          <div className="preview-content-grid">
            <div className="preview-chart-card">
              <div className="preview-card-heading">
                <span><strong>Attendance overview</strong><small>Weekly snapshot</small></span>
                <span className="preview-period">This week⌄</span>
              </div>
              <div className="preview-chart">
                <div className="preview-chart-y">
                  <span>100%</span><span>75%</span><span>50%</span><span>25%</span>
                </div>
                <svg viewBox="0 0 360 130" role="img" aria-label="Illustrative attendance trend chart">
                  <defs>
                    <linearGradient id="previewChartFill" x1="0" x2="0" y1="0" y2="1">
                      <stop offset="0%" stopColor="#16a36a" stopOpacity=".2" />
                      <stop offset="100%" stopColor="#16a36a" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d="M10 100 L58 74 L108 84 L158 40 L208 58 L258 32 L308 44 L350 18 L350 126 L10 126 Z" fill="url(#previewChartFill)" />
                  <path d="M10 100 L58 74 L108 84 L158 40 L208 58 L258 32 L308 44 L350 18" fill="none" stroke="#159765" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  {[['10', '100'], ['58', '74'], ['108', '84'], ['158', '40'], ['208', '58'], ['258', '32'], ['308', '44'], ['350', '18']].map(([cx, cy]) => (
                    <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4" fill="#fff" stroke="#159765" strokeWidth="2.5" />
                  ))}
                </svg>
              </div>
              <div className="preview-chart-x"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span></div>
            </div>
            <div className="preview-activity-card">
              <div className="preview-card-heading">
                <span><strong>Recent activity</strong><small>Across your school</small></span>
                <ArrowUpRight size={16} />
              </div>
              <div className="preview-activity"><span className="activity-dot green" /><span><strong>Assignment graded</strong><small>Mathematics · Grade 8</small></span><time>2m</time></div>
              <div className="preview-activity"><span className="activity-dot blue" /><span><strong>Attendance recorded</strong><small>Class 6 · Section A</small></span><time>18m</time></div>
              <div className="preview-activity"><span className="activity-dot amber" /><span><strong>Fee payment received</strong><small>Student account updated</small></span><time>1h</time></div>
            </div>
          </div>
          <div className="preview-data-note">Illustrative dashboard preview · sample data</div>
        </div>
      </div>
      <div className="preview-floating-card">
        <span className="floating-check"><CheckCircle2 size={18} /></span>
        <span><strong>Everything in one view</strong><small>Students, staff, and school operations</small></span>
      </div>
    </div>
  );
}

export default function PublicLandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <main className="marketing-site">
      <header className="marketing-header">
        <a className="marketing-logo" href="#home" aria-label="EduManage home" onClick={closeMenu}>
          <span className="marketing-logo-mark"><GraduationCap size={25} strokeWidth={2.2} /></span>
          <span className="marketing-logo-copy">
            <strong>Edu<span>Manage</span></strong>
            <small>School management, connected.</small>
          </span>
        </a>

        <button
          className="marketing-menu-toggle"
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>

        <nav className={`marketing-nav${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
          <a className="active" href="#home" onClick={closeMenu}>Home</a>
          {navigation.map((item) => (
            <a key={item.href} href={item.href} onClick={closeMenu}>{item.label}</a>
          ))}
          <a href="#contact" onClick={closeMenu}>Contact</a>
          <Link to="/login?mode=signup" onClick={closeMenu}>Request account</Link>
          <Link to="/login?mode=password-reset" onClick={closeMenu}>Password reset</Link>
        </nav>

        <Link className="marketing-header-cta" to="/login">
          Sign in <ArrowUpRight size={16} />
        </Link>
      </header>

      <section className="marketing-hero" id="home">
        <div className="marketing-hero-copy">
          <div className="marketing-eyebrow"><span /> BUILT FOR THE PEOPLE WHO RUN SCHOOLS</div>
          <h1>Make school management feel <span>simpler.</span></h1>
          <p className="marketing-hero-lead">
            Give your team one clear place for students, teaching, attendance, and everyday school operations.
          </p>
          <ul className="marketing-checklist">
            <li><CheckCircle2 size={18} /> Keep student and staff records organized</li>
            <li><CheckCircle2 size={18} /> Connect attendance, classes, and results</li>
            <li><CheckCircle2 size={18} /> Make fees and family communication easier</li>
          </ul>
          <div className="marketing-hero-actions">
            <Link className="marketing-button primary" to="/login">Explore your portal <ArrowRight size={17} /></Link>
            <a className="marketing-button secondary" href="#features"><span className="button-play">↓</span> See what’s inside</a>
          </div>
          <p className="marketing-hero-note">For school leaders, teachers, families, and students.</p>
        </div>
        <DashboardPreview />
      </section>

      <section className="marketing-proof" aria-label="Platform highlights">
        <div><span className="proof-icon green"><Users size={20} /></span><span><strong>5 connected portals</strong><small>Tools for every school role</small></span></div>
        <div><span className="proof-icon blue"><CalendarCheck2 size={20} /></span><span><strong>One shared view</strong><small>Stay on top of daily activity</small></span></div>
        <div><span className="proof-icon amber"><ClipboardCheck size={20} /></span><span><strong>Clear workflows</strong><small>From admissions to results</small></span></div>
        <div className="proof-caption">Designed around the rhythm of a school day</div>
      </section>

      <section className="marketing-section features-section" id="features">
        <div className="marketing-section-heading">
          <span className="section-kicker">LESS ADMIN. MORE MOMENTUM.</span>
          <h2>Everything your school needs, <span>working together.</span></h2>
          <p>Bring everyday tasks into one approachable workspace, so your team can spend less time switching tools and more time supporting learning.</p>
        </div>
        <div className="marketing-feature-grid" id="modules">
          {modules.map(({ icon: Icon, title, description, tone }) => (
            <article className="marketing-feature-card" key={title}>
              <span className={`feature-icon ${tone}`}><Icon size={21} /></span>
              <h3>{title}</h3>
              <p>{description}</p>
              <a href="#contact" aria-label={`Learn about ${title}`}>Explore module <ArrowUpRight size={15} /></a>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-benefits" id="benefits">
        <div className="benefits-visual" aria-hidden="true">
          <div className="benefits-orb orb-one" />
          <div className="benefits-orb orb-two" />
          <div className="benefit-mini-card">
            <span className="benefit-mini-header"><span /> SCHOOL DAY AT A GLANCE</span>
            <div className="benefit-progress-row"><span>Attendance</span><strong>94.8%</strong></div>
            <div className="benefit-progress"><span style={{ width: '78%' }} /></div>
            <div className="benefit-progress-row"><span>Assignments reviewed</span><strong>32 / 40</strong></div>
            <div className="benefit-progress"><span className="blue-bar" style={{ width: '80%' }} /></div>
            <div className="benefit-mini-footer"><CheckCircle2 size={16} /> Your team has the latest updates</div>
          </div>
          <div className="benefit-role-card"><Users size={17} /><span>Shared with your school team</span></div>
        </div>
        <div className="benefits-copy">
          <span className="section-kicker">A BETTER WAY TO WORK TOGETHER</span>
          <h2>More clarity for your team. More time for <span>what matters.</span></h2>
          <p>When the essentials live together, it’s easier to spot what needs attention and keep your school moving in the same direction.</p>
          <div className="benefit-list">
            <div><span>01</span><p><strong>Spend less time chasing information</strong><small>Keep day-to-day records accessible to the people who need them.</small></p></div>
            <div><span>02</span><p><strong>Give every role a clearer workspace</strong><small>Focused portals help staff, families, and learners find their next step.</small></p></div>
            <div><span>03</span><p><strong>Keep school operations connected</strong><small>Bring academic and administrative workflows into one shared system.</small></p></div>
          </div>
        </div>
      </section>

      <section className="marketing-about" id="about">
        <div className="about-mark"><GraduationCap size={27} /></div>
        <div>
          <span className="section-kicker">MADE FOR SCHOOL COMMUNITIES</span>
          <h2>Technology should make the school day easier.</h2>
          <p>EduManage brings together the people and processes behind a school—so administrators can stay organized, educators can focus on teaching, and families can stay in the loop.</p>
        </div>
        <Link className="about-link" to="/login">Meet your workspace <ArrowRight size={17} /></Link>
      </section>

      <section className="marketing-final-cta" id="contact">
        <div className="final-cta-pattern" aria-hidden="true" />
        <div className="final-cta-copy">
          <span className="section-kicker">YOUR SCHOOL, A LITTLE MORE IN SYNC</span>
          <h2>Ready to make everyday school work simpler?</h2>
          <p>Explore the EduManage workspace and see how your school’s roles and routines fit together.</p>
        </div>
        <Link className="marketing-button final-cta-button" to="/login">Go to your portal <ArrowRight size={17} /></Link>
      </section>

      <footer className="marketing-footer">
        <a className="marketing-logo footer-logo" href="#home">
          <span className="marketing-logo-mark"><GraduationCap size={23} strokeWidth={2.2} /></span>
          <span className="marketing-logo-copy"><strong>Edu<span>Manage</span></strong><small>School management, connected.</small></span>
        </a>
        <span>© {new Date().getFullYear()} EduManage. Supporting better school days.</span>
        <Link to="/login">Sign in <ArrowRight size={14} /></Link>
      </footer>
    </main>
  );
}
