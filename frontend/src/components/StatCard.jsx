import { motion } from 'framer-motion';
import { ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';
import { Link } from 'react-router-dom';

const MotionLink = motion(Link);

export default function StatCard({ title, value, icon: Icon, trend, trendLabel, color = 'emerald', delay = 0, to }) {
  const isUp = trend && trend.startsWith('+');
  const isDown = trend && trend.startsWith('-');
  const cardProps = {
    className: `stat-card${to ? ' stat-card-link' : ''}`,
    initial: { opacity: 0, y: 15 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.35, delay },
  };

  const content = (
    <>
      <div className="stat-top">
        <span className="stat-label">{title}</span>
        <div className={`stat-icon-wrapper ${color}`}>
          {Icon && <Icon size={22} />}
        </div>
      </div>

      <div className="stat-value">{value}</div>

      {trend && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: -4 }}>
          <span className={`stat-trend ${isUp ? 'up' : isDown ? 'down' : 'neutral'}`}>
            {isUp && <ArrowUpRight size={13} />}
            {isDown && <ArrowDownRight size={13} />}
            {!isUp && !isDown && <Minus size={13} />}
            {trend}
          </span>
          {trendLabel && (
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{trendLabel}</span>
          )}
        </div>
      )}
    </>
  );

  if (to) {
    return (
      <MotionLink {...cardProps} to={to} aria-label={`${title}: ${value}`}>
        {content}
      </MotionLink>
    );
  }

  return <motion.div {...cardProps}>{content}</motion.div>;
}
