import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Camera,
  ChevronDown,
  Coins,
  Crown,
  Gauge,
  History,
  LogOut,
  MapPin,
  MapPinned,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { getMyReputationSummary } from '../services/reputationApi.js';

function formatRequirement(item) {
  if (!item) return '';
  if (item.key === 'approvalRate') {
    return `${item.current}% / ${item.target}% được duyệt`;
  }
  if (item.key === 'accountAgeDays') {
    return `${item.current}/${item.target} ngày hoạt động`;
  }
  if (item.key === 'score') {
    return `${item.current}/${item.target} uy tín`;
  }
  if (item.key === 'approvedCount') {
    return `${item.current}/${item.target} đóng góp được duyệt`;
  }
  if (item.key === 'qualityPoints') {
    return `${item.current}/${item.target} điểm chất lượng`;
  }
  if (item.key === 'trustScore') {
    return `${item.current}/${item.target} trust`;
  }
  return `${item.current}/${item.target} ${item.label}`;
}

function historyLabel(item) {
  if (item?.type === 'CONTRIBUTION_APPROVED') return 'Đóng góp được duyệt';
  if (item?.type === 'CONTRIBUTION_REJECTED') return 'Đóng góp chưa được duyệt';
  if (item?.type === 'ADMIN_REPUTATION_CONTROL') return 'Admin điều chỉnh Reputation';
  if (item?.type === 'ADMIN_REPUTATION_CONTROL_CLEARED') return 'Admin gỡ điều chỉnh Reputation';
  return 'Uy tín được cập nhật';
}

function permissionSummary(permissions) {
  if (!permissions) return 'Hàng chờ kiểm duyệt tiêu chuẩn';
  if (permissions.expeditedReview) {
    return permissions.sensitiveCorrections
      ? 'Ưu tiên duyệt cao · mở đề xuất chỉnh sửa nâng cao'
      : 'Ưu tiên duyệt cao';
  }
  if (permissions.advancedSuggestions) return 'Ưu tiên duyệt · mở đề xuất nâng cao';
  return `Hàng chờ ${String(permissions.priorityLabel || 'tiêu chuẩn').toLowerCase()}`;
}

function confidenceLabel(band) {
  if (band === 'HIGH') return 'Cao';
  if (band === 'MEDIUM') return 'Trung bình';
  return 'Đang xây dựng';
}

function freshnessLabel(state) {
  const labels = {
    BUILDING: 'Đang xây dựng dữ liệu',
    ACTIVE: 'Hoạt động gần đây',
    COOLING: 'Ít hoạt động',
    STALE: 'Hoạt động đã cũ',
    DORMANT: 'Lâu chưa hoạt động'
  };
  return labels[state] || 'Đang theo dõi';
}

function expertiseTierLabel(tier) {
  if (tier === 'EXPERT') return 'Chuyên gia';
  if (tier === 'SPECIALIST') return 'Chuyên môn';
  return 'Đang xây dựng';
}

export default function ExplorerProfile({
  user,
  stats,
  onLogout,
  onOpenStat
}) {
  const [privateReputation, setPrivateReputation] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getMyReputationSummary()
      .then((data) => {
        if (!cancelled) setPrivateReputation(data?.reputation || null);
      })
      .catch(() => {
        if (!cancelled) setPrivateReputation(null);
      });
    return () => { cancelled = true; };
  }, [user?.id]);

  const initials = (user?.name || '?')
    .trim().split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const reputation = privateReputation || user?.reputation || user?.explorerLevel || null;
  const rawLevelLabel = reputation?.name;
  const localizedLevelLabels = {
    'Trusted Explorer': 'Người đóng góp tin cậy',
    Explorer: 'Người khám phá',
    'New Explorer': 'Thành viên mới',
    'Local Explorer': 'Người đóng góp',
    'Hòa Lạc Expert': 'Chuyên gia địa phương',
    'Hòa Lạc Insider': 'Chuyên gia địa phương'
  };
  const levelLabel = localizedLevelLabels[rawLevelLabel]
    || rawLevelLabel
    || 'Thành viên mới';
  const reputationScore = Number(reputation?.score || 0);
  const hasExpertise = Boolean(reputation?.expertise?.primaryArea || reputation?.expertise?.primaryDomain || reputation?.expertise?.badges?.length);
  const reputationProgress = Math.min(Math.max(Number(reputation?.progress || 0), 0), 1);
  const nextLevel = reputation?.nextLevel || null;
  const blockers = Array.isArray(reputation?.blockers)
    ? reputation.blockers.slice(0, 3)
    : [];
  const permissions = reputation?.permissions || null;
  const history = Array.isArray(reputation?.history) ? reputation.history.slice(0, 3) : [];
  const confidence = reputation?.confidence || null;
  const freshness = reputation?.freshness || null;
  const stability = reputation?.stability || null;
  const expertise = reputation?.expertise || null;
  const expertiseBadges = Array.isArray(expertise?.badges) ? expertise.badges.slice(0, 4) : [];
  const primaryArea = expertise?.primaryArea || null;
  const primaryDomain = expertise?.primaryDomain || null;

  return (
    <section className="explorer-card explorer-card-light">
      <div className="explorer-profile-top">
        <div className="explorer-identity">
          <div className="explorer-avatar">
            {initials}
            <span className="explorer-avatar-crown" aria-hidden="true">
              <Crown size={14} />
            </span>
          </div>

          <div className="explorer-identity-copy">
            <span className="trusted-badge">
              <Crown size={14} />
              {levelLabel}
            </span>
            <h1>{user?.name}</h1>
            <p>
              {user?.bio || 'Chưa có giới thiệu. Hãy cập nhật thông tin cá nhân của bạn.'}
            </p>
          </div>
        </div>

        {onLogout && (
          <button
            type="button"
            className="explorer-mobile-logout"
            onClick={onLogout}
            aria-label="Đăng xuất"
            title="Đăng xuất"
          >
            <LogOut size={14} />
            <span>Đăng xuất</span>
          </button>
        )}
      </div>

      <div className="profile-metric-grid" aria-label="Điểm tài khoản">
        <div className="profile-metric-card reputation"><span><ShieldCheck size={19}/> Điểm uy tín</span><strong>{reputationScore}<small>/100</small></strong></div>
        <div className="profile-metric-card points"><span><Coins size={19}/> Điểm thưởng</span><strong>{(user?.points ?? 0).toLocaleString('vi-VN')}<small>điểm</small></strong></div>
      </div>

      {/* Independent stat classes avoid inherited legacy grid and wrapping rules. */}
      <div className="hm-profile-stat-grid" aria-label="Thống kê đóng góp">
        <button type="button" className="hm-profile-stat-card" onClick={() => onOpenStat?.('places')}>
          <span className="hm-profile-stat-heading">
            <span className="hm-profile-stat-icon place"><MapPin size={20} aria-hidden="true" /></span>
            <span className="hm-profile-stat-label">Địa điểm</span>
          </span>
          <b className="hm-profile-stat-value">{stats?.placesContributed ?? 0}</b>
        </button>

        <button type="button" className="hm-profile-stat-card" onClick={() => onOpenStat?.('photos')}>
          <span className="hm-profile-stat-heading">
            <span className="hm-profile-stat-icon photo"><Camera size={20} aria-hidden="true" /></span>
            <span className="hm-profile-stat-label">Ảnh thực tế</span>
          </span>
          <b className="hm-profile-stat-value">{stats?.photosContributed ?? 0}</b>
        </button>

        <div className="hm-profile-stat-card">
          <span className="hm-profile-stat-heading">
            <span className="hm-profile-stat-icon verify"><BadgeCheck size={20} aria-hidden="true" /></span>
            <span className="hm-profile-stat-label" title="Tỷ lệ được duyệt">Tỷ lệ duyệt</span>
          </span>
          <b className="hm-profile-stat-value">{stats?.approvalRate != null ? Math.round(stats.approvalRate * 100) + '%' : '—'}</b>
        </div>
      </div>

      <div className="explorer-reputation-strip">
        <div className="explorer-reputation-heading">
          <span>
            <ShieldCheck size={15} />
            <b>Uy tín & cấp thành viên</b>
          </span>
          <em>
            {nextLevel ? `Tiến tới ${localizedLevelLabels[nextLevel.name] || nextLevel.name}` : reputation ? 'Bạn đã đạt cấp cao nhất' : 'Chưa có dữ liệu cấp thành viên'}
          </em>
        </div>

        <div className="explorer-reputation-v22-meta">
          <span className={'confidence ' + String(confidence?.band || 'LOW').toLowerCase()}>
            <Gauge size={13} /> Độ tin cậy {Number(confidence?.score || 0)}/100 · {confidenceLabel(confidence?.band)}
          </span>
          <span className={'freshness ' + String(freshness?.state || 'BUILDING').toLowerCase()}>
            {freshnessLabel(freshness?.state)}
            {Number(freshness?.penalty || 0) > 0 ? ` · -${freshness.penalty} điểm` : ''}
          </span>
          {stability?.atRisk && (
            <span className="risk"><AlertTriangle size={12} /> Cấp hiện tại cần được duy trì</span>
          )}
        </div>

        <div className="explorer-reputation-track" role="progressbar" aria-label="Tiến độ cấp thành viên" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(reputationProgress * 100)}>
          <span style={{ width: `${Math.round(reputationProgress * 100)}%` }} />
        </div>
        <div className="explorer-reputation-foot">
          <span>{Math.round(reputationProgress * 100)}% tiến độ</span>
          {blockers.length > 0 ? (
            <div className="explorer-reputation-blockers">
              {blockers.map((item) => (
                <span key={item.key}>{formatRequirement(item)}</span>
              ))}
            </div>
          ) : (
            <span className="explorer-reputation-ready">Đã đủ mọi điều kiện cấp hiện tại</span>
          )}
        </div>

        <div className="explorer-reputation-permission">
          <Sparkles size={14} />
          <span>{permissionSummary(permissions)}</span>
          <em>{permissions?.confidenceGated ? 'Quyền giới hạn theo độ tin cậy' : 'Không cấp quyền tự duyệt'}</em>
        </div>

        {(hasExpertise || history.length > 0) && <details className="profile-reputation-details">
          <summary><span>Chuyên môn và lịch sử uy tín</span><ChevronDown size={18} aria-hidden="true"/></summary>
        {(primaryArea || primaryDomain || expertiseBadges.length > 0) && (
          <div className="explorer-expertise-v23">
            <div className="explorer-expertise-v23-head">
              <span><Award size={14} /><b>Chuyên môn đã chứng minh</b></span>
              <em>{Number(expertise?.expertCount || 0)} chuyên gia · {Number(expertise?.specialistCount || 0)} chuyên môn</em>
            </div>
            <div className="explorer-expertise-v23-grid">
              {primaryArea && (
                <article>
                  <MapPinned size={15} />
                  <span><small>KHU VỰC MẠNH NHẤT</small><b>{primaryArea.label}</b></span>
                  <em>{primaryArea.score}/100 · {expertiseTierLabel(primaryArea.tier)}</em>
                </article>
              )}
              {primaryDomain && (
                <article>
                  <Sparkles size={15} />
                  <span><small>CHUYÊN MÔN MẠNH NHẤT</small><b>{primaryDomain.label}</b></span>
                  <em>{primaryDomain.score}/100 · {expertiseTierLabel(primaryDomain.tier)}</em>
                </article>
              )}
            </div>
            {expertiseBadges.length > 0 && (
              <div className="explorer-expertise-badges">
                {expertiseBadges.map((badge) => (
                  <span className={badge.tier === 'EXPERT' ? 'expert' : 'specialist'} key={badge.code}>
                    <Award size={12} /> {badge.title}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {history.length > 0 && (
          <div className="explorer-reputation-history">
            <div className="explorer-reputation-history-title">
              <History size={14} />
              <b>Lịch sử uy tín gần đây</b>
            </div>
            <div className="explorer-reputation-history-list">
              {history.map((item) => (
                <div key={item.id}>
                  <span>
                    <b>{historyLabel(item)}</b>
                    <small>{new Date(item.createdAt).toLocaleDateString('vi-VN')}</small>
                  </span>
                  <em className={Number(item.delta) >= 0 ? 'positive' : 'negative'}>
                    {Number(item.delta) > 0 ? '+' : ''}{Number(item.delta)}
                  </em>
                </div>
              ))}
            </div>
          </div>
        )}
        </details>}
      </div>

    </section>
  );
}