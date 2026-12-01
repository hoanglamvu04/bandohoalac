import { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  Building2,
  ChevronDown,
  ChevronRight,
  Download,
  LogOut,
  MapPinned,
  Home,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  UtensilsCrossed
} from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useBrand } from '../context/BrandContext.jsx';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead
} from '../services/api.js';

const navItems = [
  { to: '/kham-pha', label: 'Khám phá', compact: 'explore' },
  { to: '/leaderboard', label: 'Cộng đồng', compact: 'secondary' },
  { to: '/doi-tac', label: 'Đối tác', compact: 'secondary' },
  { to: '/gop-y', label: 'Góp ý', compact: 'secondary' }
];

const mapNavItems = [
  {
    to: '/map',
    label: 'Bản đồ chung',
    description: 'Tất cả địa điểm và lớp dữ liệu Hòa Lạc',
    icon: MapPinned,
    mode: 'default'
  },
  {
    to: '/map?vertical=housing&category=bat-dong-san',
    label: 'Bản đồ bất động sản',
    description: 'Tin bán, cho thuê, giá và diện tích đã được duyệt',
    icon: Home,
    mode: 'housing'
  },
  {
    to: '/map?vertical=food',
    label: 'Bản đồ ăn uống',
    description: 'Quán ăn, cafe, đang mở và địa điểm gần bạn',
    icon: UtensilsCrossed,
    mode: 'food'
  }
];

function notificationTarget(item) {
  if (item?.data?.contributionType === 'REPORT_CLOSED') return '/profile';
  if (item?.data?.placeId) return '/place/' + item.data.placeId;
  if (item?.data?.contributionId) return '/profile';
  return '/profile';
}

export default function Navbar() {
  const { user, logout, isModerator } = useAuth();
  const { brand } = useBrand();
  const navigate = useNavigate();
  const location = useLocation();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mapMenuOpen, setMapMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [mobileAccountOpen, setMobileAccountOpen] = useState(false);
  const [homeSearch, setHomeSearch] = useState('');
  const [homeHeaderScrolled, setHomeHeaderScrolled] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(() =>
    typeof window !== 'undefined' && (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator?.standalone === true
    )
  );
  const notificationRef = useRef(null);
  const mapMenuRef = useRef(null);
  const moreMenuRef = useRef(null);
  const mobileAccountRef = useRef(null);
  const desktopAccountRef = useRef(null);

  const partnerMemberships = user?.partnerAccess?.memberships || [];
  const isPartnerStaffOnly = partnerMemberships.length > 0
    && partnerMemberships.every((membership) => membership.role === 'STAFF');
  const partnerTarget = isPartnerStaffOnly ? '/partner/scanner' : '/partner';

  const isHome = location.pathname === '/';
  // Replace only the old PWA default; preserve a custom compact brand asset.
  const compactLogoUrl = !brand.compactLogoUrl || String(brand.compactLogoUrl).split(/[?#]/)[0].split('/').pop() === 'pwa-icon.svg'
    ? '/logo-compact.svg' : brand.compactLogoUrl;
  const accountInitial = String(user?.name || user?.email || 'U').trim().charAt(0).toUpperCase();

  const handleLogout = () => {
    setNotificationsOpen(false);
    setMobileAccountOpen(false);
    logout();
    setNotifications([]);
    setUnreadCount(0);
    navigate('/');
  };

  function loadNotifications() {
    if (!user) return;
    getNotifications({ limit: 8 })
      .then((data) => {
        setNotifications(Array.isArray(data?.items) ? data.items : []);
        setUnreadCount(Number(data?.unreadCount) || 0);
      })
      .catch(() => {});
  }

  useEffect(() => {
    loadNotifications();
    if (!user) return undefined;

    const timer = window.setInterval(loadNotifications, 60000);
    return () => window.clearInterval(timer);
  }, [user?.id]);

  useEffect(() => {
    function onBeforeInstallPrompt(event) {
      event.preventDefault();
      setInstallPrompt(event);
    }

    function onAppInstalled() {
      setInstalled(true);
      setInstallPrompt(null);
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!isHome || typeof window === 'undefined') {
      setHomeHeaderScrolled(false);
      return undefined;
    }

    function syncHomeHeader() {
      const hero = document.querySelector('.reference-home-hero');
      const scrolled = hero
        ? hero.getBoundingClientRect().bottom <= 92
        : window.scrollY > 320;
      setHomeHeaderScrolled(scrolled);
    }

    syncHomeHeader();
    window.addEventListener('scroll', syncHomeHeader, { passive: true });
    window.addEventListener('resize', syncHomeHeader);

    return () => {
      window.removeEventListener('scroll', syncHomeHeader);
      window.removeEventListener('resize', syncHomeHeader);
    };
  }, [isHome]);

  useEffect(() => {
    function onPointerDown(event) {
      if (notificationRef.current && !notificationRef.current.contains(event.target)) {
        setNotificationsOpen(false);
      }

      if (mapMenuRef.current && !mapMenuRef.current.contains(event.target)) {
        setMapMenuOpen(false);
      }

      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target)) {
        setMoreMenuOpen(false);
      }

      const insideMobileAccount = mobileAccountRef.current?.contains(event.target);
      const insideDesktopAccount = desktopAccountRef.current?.contains(event.target);
      if (!insideMobileAccount && !insideDesktopAccount) {
        setMobileAccountOpen(false);
      }
    }
    function onKeyDown(event) {
      if (event.key !== 'Escape' || !moreMenuRef.current?.contains(document.activeElement)) return;
      if (moreMenuRef.current.querySelector('[aria-expanded="true"]')) {
        setMoreMenuOpen(false);
        moreMenuRef.current.querySelector('button')?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    setNotificationsOpen(false);
    setMapMenuOpen(false);
    setMoreMenuOpen(false);
    setMobileAccountOpen(false);
  }, [location.pathname, location.search]);

  function submitHomeHeaderSearch(event) {
    event.preventDefault();
    const needle = homeSearch.trim();
    navigate('/map' + (needle ? '?q=' + encodeURIComponent(needle) : ''));
  }

  async function openNotification(item) {
    if (!item.readAt) {
      try {
        await markNotificationRead(item.id);
        setUnreadCount((current) => Math.max(0, current - 1));
        setNotifications((current) =>
          current.map((notification) =>
            notification.id === item.id
              ? { ...notification, readAt: new Date().toISOString() }
              : notification
          )
        );
      } catch {
        // Navigation should still work if marking as read fails.
      }
    }

    setNotificationsOpen(false);
    navigate(notificationTarget(item));
  }

  async function installApp() {
    if (!installPrompt) return;

    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setInstalled(true);
      }
    } finally {
      setInstallPrompt(null);
      setMobileAccountOpen(false);
    }
  }

  async function markAllRead() {
    try {
      await markAllNotificationsRead();
      setUnreadCount(0);
      setNotifications((current) =>
        current.map((item) => ({
          ...item,
          readAt: item.readAt || new Date().toISOString()
        }))
      );
    } catch {
      // Keep dropdown usable even when the request fails.
    }
  }

  function renderAccountMenu(className) {
    if (!user || !mobileAccountOpen) return null;

    return (
      <div className={className}>
        <div className="compact-account-summary">
          <span className="compact-account-avatar">{accountInitial}</span>
          <div>
            <b>{user.name || 'Thành viên Hola Maps'}</b>
            <small>{user.email || 'Tài khoản Hola Maps'}</small>
          </div>
        </div>

        <Link to="/profile" onClick={() => setMobileAccountOpen(false)}>
          <UserRound size={16} />
          Trang cá nhân
        </Link>
        <Link to="/dang-tin-bat-dong-san" onClick={() => setMobileAccountOpen(false)}>
          <Building2 size={16} />
          Đăng tin bất động sản
        </Link>
        <Link to="/tin-bat-dong-san-cua-toi" onClick={() => setMobileAccountOpen(false)}>
          <Home size={16} />
          Quản lý tin bất động sản
        </Link>
        <Link to="/gop-y" onClick={() => setMobileAccountOpen(false)}>
          <BadgeCheck size={16} />
          Góp ý / báo lỗi
        </Link>
        <Link to="/security" onClick={() => setMobileAccountOpen(false)}>
          <ShieldCheck size={16} />
          Bảo mật tài khoản
        </Link>
        <Link to="/quyen-rieng-tu" onClick={() => setMobileAccountOpen(false)}>
          <ShieldCheck size={16} />
          Quyền riêng tư
        </Link>
        <Link to="/verify" onClick={() => setMobileAccountOpen(false)}>
          <BadgeCheck size={16} />
          Xác minh cộng đồng
        </Link>
        {user?.partnerAccess?.hasAccess && (
          <Link to={partnerTarget} onClick={() => setMobileAccountOpen(false)}>
            <Building2 size={16} />
            {isPartnerStaffOnly ? 'Máy quét Partner' : 'Partner Portal'}
          </Link>
        )}
        {isModerator && (
          <Link to="/admin" onClick={() => setMobileAccountOpen(false)}>
            <ShieldCheck size={16} />
            Quản trị
          </Link>
        )}
        <button className="compact-account-logout" type="button" onClick={handleLogout}>
          <LogOut size={16} />
          Đăng xuất
        </button>
      </div>
    );
  }

  return (
    <header
      className={[
        'navbar premium-navbar modern-blue-navbar reference-navbar compact-product-navbar balanced-product-navbar',
        isHome ? 'home-navbar' : '',
        isHome && homeHeaderScrolled ? 'home-navbar-scrolled' : ''
      ].filter(Boolean).join(' ')}
      style={{
        '--brand-header-desktop-width': brand.headerLogoDesktopWidth + 'px',
        '--brand-header-mobile-width': brand.headerLogoMobileWidth + 'px',
        '--brand-header-compact-width': brand.headerLogoCompactWidth + 'px'
      }}
    >
      <Link className="brand premium-brand brand-official" to="/" aria-label="Hola Maps">
        <span className="brand-official-lockup">
          <img className="brand-official-logo brand-logo-main" src={brand.headerLogoUrl} alt="Hola Maps" />
          <img className="brand-official-logo brand-logo-compact" src={compactLogoUrl} alt="Hola Maps" />
        </span>
      </Link>

      {location.pathname === '/map' && <div id="hola-mobile-map-search-slot" className="mobile-map-search-slot" hidden />}

      {isHome && (
        <form className="mobile-home-search" onSubmit={submitHomeHeaderSearch}>
          <Search size={16} />
          <input
            value={homeSearch}
            onChange={(event) => setHomeSearch(event.target.value)}
            placeholder="Tìm ở Hòa Lạc..."
            aria-label="Tìm địa điểm ở Hòa Lạc"
          />
        </form>
      )}

      <nav className="desktop-nav premium-desktop-nav compact-primary-nav" aria-label="Điều hướng chính">
        <div className="nav-map-switcher" ref={mapMenuRef}>
          <button
            type="button"
            className={location.pathname === '/map' ? 'nav-link nav-map-trigger active' : 'nav-link nav-map-trigger'}
            onClick={() => setMapMenuOpen((value) => !value)}
            aria-expanded={mapMenuOpen}
            aria-haspopup="menu"
          >
            Bản đồ
            <ChevronDown className="nav-map-chevron" size={13}/>
          </button>

          {mapMenuOpen && (
            <div className="nav-map-menu" role="menu">
              <div className="nav-map-menu-head">
                <span>CHỌN BẢN ĐỒ</span>
                <b>Khám phá Hòa Lạc theo nhu cầu</b>
              </div>

              {mapNavItems.map(({to,label,description,icon:Icon,mode}) => {
                const vertical = new URLSearchParams(location.search).get('vertical') || '';
                const active = location.pathname === '/map' && (
                  mode === 'housing'
                    ? vertical === 'housing'
                    : mode === 'food'
                      ? vertical === 'food'
                      : !vertical
                );

                return (
                  <Link
                    key={to}
                    to={to}
                    role="menuitem"
                    className={active ? 'nav-map-option active' : 'nav-map-option'}
                    onClick={() => setMapMenuOpen(false)}
                  >
                    <span className={'nav-map-option-icon ' + mode}><Icon size={18}/></span>
                    <span className="nav-map-option-copy">
                      <b>{label}</b>
                      <small>{description}</small>
                    </span>
                    <ChevronRight size={15}/>
                  </Link>
                );
              })}
              <Link
                className="nav-estate-map-action"
                to="/dang-tin-bat-dong-san"
                role="menuitem"
                onClick={() => setMapMenuOpen(false)}
              >
                <Plus size={17} />
                <span>
                  <b>Đăng tin bất động sản</b>
                  <small>Chọn vị trí, nhập giá và gửi chờ duyệt</small>
                </span>
                <ChevronRight size={15} />
              </Link>
            </div>
          )}
        </div>

        {navItems.map(({to,label,compact}) => (
          <NavLink
            key={to}
            to={to}
            className={({isActive}) => 'nav-link nav-primary-' + compact + (isActive ? ' active' : '')}
          >
            {label}
          </NavLink>
        ))}
        <div className="nav-more-switcher" ref={moreMenuRef}>
          <button
            type="button"
            className="nav-link nav-more-trigger"
            aria-expanded={moreMenuOpen}
            aria-controls="desktop-nav-more"
            onClick={() => setMoreMenuOpen((value) => !value)}
          >
            Thêm <ChevronDown size={13} />
          </button>
          {moreMenuOpen && (
            <div className="nav-more-menu" id="desktop-nav-more">
              {navItems.map(({to,label,compact}) => (
                <NavLink
                  key={to}
                  to={to}
                  className={'nav-more-option nav-more-' + compact}
                  onClick={() => setMoreMenuOpen(false)}
                >
                  {label}
                </NavLink>
              ))}
              <NavLink to="/quyen-rieng-tu" className="nav-more-option" onClick={() => setMoreMenuOpen(false)}>Quyền riêng tư</NavLink>
            </div>
          )}
        </div>
      </nav>

      <div className="nav-actions premium-nav-actions compact-nav-actions">
        <Link className="nav-partner-entry" to="/doi-tac"><Building2 size={16}/>Đối tác</Link>
        <Link className="nav-cta" to="/contribute"><Plus size={17}/>Đóng góp</Link>
        <Link className="nav-estate-entry" to="/dang-tin-bat-dong-san" aria-label="Đăng tin bất động sản chờ duyệt">
          <Building2 size={16} />
          <span>Đăng tin BĐS</span>
        </Link>

        {!installed && installPrompt && (
          <button className="nav-install compact-install-button" type="button" aria-label="Cài app" title="Cài ứng dụng" onClick={installApp}>
            <Download size={16} />
            <span>Cài app</span>
          </button>
        )}

        {user && (
          <div className="nav-notification-control" ref={notificationRef}>
            <button
              className="nav-notification-button"
              type="button"
              onClick={() => {
                setMobileAccountOpen(false);
                setNotificationsOpen((value) => !value);
              }}
              aria-label="Thông báo"
              aria-expanded={notificationsOpen}
              aria-controls={notificationsOpen ? 'hola-notification-panel' : undefined}
            >
              <Bell size={18} />
              {unreadCount > 0 && <span>{Math.min(unreadCount, 99)}</span>}
            </button>

            {notificationsOpen && (
              <div className="nav-notification-menu" id="hola-notification-panel" role="region" aria-label="Danh sách thông báo">
                <div className="nav-notification-head">
                  <div><b>Thông báo</b><span>{unreadCount} chưa đọc</span></div>
                  {unreadCount > 0 && <button type="button" onClick={markAllRead}>Đọc tất cả</button>}
                </div>

                {!notifications.length ? (
                  <div className="nav-notification-empty">Chưa có thông báo mới.</div>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={item.readAt ? 'nav-notification-item' : 'nav-notification-item unread'}
                      onClick={() => openNotification(item)}
                    >
                      <i />
                      <span>
                        <b>{item.title}</b>
                        <p>{item.message}</p>
                        <small>{new Date(item.createdAt).toLocaleString('vi-VN')}</small>
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {user ? (
          <div className="desktop-account-control desktop-account-menu-control" ref={desktopAccountRef}>
            <button
              className="nav-user compact-account-button"
              type="button"
              onClick={() => {
                setNotificationsOpen(false);
                setMobileAccountOpen((value) => !value);
              }}
              aria-label="Mở tài khoản"
              aria-expanded={mobileAccountOpen}
            >
              <span className="nav-user-avatar">{accountInitial}</span>
              <ChevronDown size={14}/>
            </button>
            {renderAccountMenu('desktop-account-menu')}
          </div>
        ) : (
          <Link className="nav-login desktop-account-control" to="/login">Đăng nhập</Link>
        )}

        <div className="mobile-account-control" ref={mobileAccountRef}>
          <button
            className="mobile-account-button"
            type="button"
            onClick={() => {
              if (!user) {
                navigate('/login');
                return;
              }
              setNotificationsOpen(false);
              setMobileAccountOpen((value) => !value);
            }}
            aria-label={user ? 'Mở tài khoản' : 'Đăng nhập'}
            aria-expanded={user ? mobileAccountOpen : undefined}
          >
            {user ? <span>{accountInitial}</span> : <UserRound size={18} />}
          </button>

          {renderAccountMenu('mobile-account-menu compact-mobile-account-menu')}
        </div>
      </div>
    </header>
  );
}
