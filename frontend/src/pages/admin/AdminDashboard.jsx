import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BadgePercent,
  Building2,
  ClipboardList,
  Code2,
  Database,
  Flag,
  Gauge,
  Images,
  LayoutDashboard,
  MapPinned,
  Megaphone,
  Palette,
  PencilRuler,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserCog,
  Users
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getAdminContributions } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';

const baseModules = [
  {
    to: '/admin/contributions',
    title: 'Duyệt đóng góp',
    description: 'Chấm điểm chất lượng và xử lý đóng góp cộng đồng.',
    icon: ClipboardList,
    tone: 'gold',
    key: 'contributions'
  },
  {
    to: '/admin/data-quality',
    title: 'Data Quality V3',
    description: 'Coverage theo khu vực, nghi trùng, dữ liệu thiếu/cũ và độ tin cậy CTV.',
    icon: Gauge,
    tone: 'green'
  }
];

const ctvLevel2Modules = [
  {
    to: '/admin/places',
    title: 'Quản lý địa điểm',
    description: 'Sửa thông tin, tọa độ, ảnh và trạng thái dữ liệu địa điểm.',
    icon: MapPinned,
    tone: 'blue'
  },
  {
    to: '/admin/place-imports',
    title: 'Nhập địa điểm hàng loạt',
    description: 'Duyệt dữ liệu mới; quản trị viên nhập JSON bằng HOLA AI Data Import.',
    icon: Database,
    tone: 'cyan'
  },
  {
    to: '/admin/photo-scanner',
    title: 'Photo Scanner',
    description: 'Quét, đối chiếu nguồn và duyệt ảnh gắn vào địa điểm.',
    icon: Images,
    tone: 'green'
  }
];

const moderatorModules = [
  {
    to: '/admin/map-editor',
    title: 'Biên tập lớp bản đồ',
    description: 'Quản lý dữ liệu đường, vùng, công trình và lớp hiển thị.',
    icon: PencilRuler,
    tone: 'green'
  }
];

const adminModules = [
  { to: '/admin/viewpoints', title: 'Quản lý Góc nhìn Hòa Lạc', description: 'Thêm ảnh, câu chuyện, vị trí; lưu nháp và xuất bản lên bản đồ.', icon: Images, tone: 'green' },
  {
    to: '/admin/housing',
    title: 'Quản lý bất động sản',
    description: 'Nhập tin bán/cho thuê, theo dõi, sửa giá và quản lý trạng thái.',
    icon: Building2,
    tone: 'blue'
  },
  {
    to: '/admin/soft-launch',
    title: 'Soft Launch · Phản hồi',
    description: 'Nhận báo lỗi, xử lý góp ý và theo dõi hiệu năng mobile/4G.',
    icon: Activity,
    tone: 'green'
  },
  {
    to: '/admin/operations',
    title: 'Giám sát vận hành',
    description: 'PostgreSQL, lỗi API, P95 và rate limit trong 15 phút gần nhất.',
    icon: Activity,
    tone: 'cyan'
  },
  {
    to: '/admin/local-seo',
    title: 'Local SEO',
    description: 'Quản lý landing page khu vực và danh mục; chỉ xuất bản khi dữ liệu địa điểm đạt ngưỡng chất lượng.',
    icon: MapPinned,
    tone: 'green'
  },
  {
    to: '/admin/ingestion',
    title: 'Auto Ingestion',
    description: 'Tự thu thập địa điểm, ảnh, provenance và tạo hàng đợi xác minh theo lịch.',
    icon: Database,
    tone: 'cyan'
  },
  {
    to: '/admin/coverage-cleanup',
    title: 'Dọn địa điểm ngoài vùng',
    description: 'Quét và ẩn hàng loạt POI nằm ngoài 9 xã đang phục vụ.',
    icon: Trash2,
    tone: 'rose'
  },
  {
    to: '/admin/halo-sync',
    title: 'HALO Sync Monitor',
    description: 'Theo dõi bài, pin, media và trạng thái đồng bộ HALO HOLA → HOLA Maps.',
    icon: Activity,
    tone: 'cyan'
  },
  {
    to: '/admin/ctv',
    title: 'CTV kiểm duyệt',
    description: 'Cấp quyền CTV, quản lý cấp 1/2 và trust score.',
    icon: UserCheck,
    tone: 'green'
  },
  {
    to: '/admin/users',
    title: 'Người dùng',
    description: 'Quản lý tài khoản, vai trò và điểm thành viên.',
    icon: UserCog,
    tone: 'violet'
  },
  {
    to: '/admin/reputation',
    title: 'Reputation Inspector',
    description: 'Giải thích uy tín, quyền theo cấp, lịch sử và tín hiệu chống farm.',
    icon: ShieldCheck,
    tone: 'green'
  },
  {
    to: '/admin/partners',
    title: 'Đối tác & Voucher',
    description: 'Quản lý địa điểm đối tác và chương trình đổi thưởng.',
    icon: BadgePercent,
    tone: 'orange'
  },
  {
    to: '/admin/missions',
    title: 'Nhiệm vụ cộng đồng',
    description: 'Tạo chiến dịch và nhiệm vụ theo từng giai đoạn.',
    icon: Flag,
    tone: 'purple'
  },
  {
    to: '/admin/ads',
    title: 'Nội dung tài trợ',
    description: 'Quản lý banner, liên kết và lịch hiển thị nội dung.',
    icon: Megaphone,
    tone: 'rose'
  },
  {
    to: '/admin/brand',
    title: 'Thương hiệu',
    description: 'Đổi logo, favicon và kích thước nhận diện toàn website.',
    icon: Palette,
    tone: 'cyan'
  },
  {
    to: '/admin/audit',
    title: 'Nhật ký hệ thống',
    description: 'Theo dõi các thao tác quản trị quan trọng trên hệ thống.',
    icon: Activity,
    tone: 'slate'
  },
  {
    to: '/admin/developer-api',
    title: 'API & Tích hợp',
    description: 'Quản lý Public API, website kết nối, API key và endpoint.',
    icon: Code2,
    tone: 'green'
  }
];

function ModuleCard({ item, pendingCount }) {
  const Icon = item.icon;
  const hasPending = item.key === 'contributions' && Number(pendingCount) > 0;
  return (
    <Link className={'admin-control-module tone-' + item.tone} to={item.to}>
      <span className="admin-control-module-icon"><Icon size={21} /></span>
      <span className="admin-control-module-copy">
        <span className="admin-control-module-title">
          <b>{item.title}</b>
          {hasPending && <em>{pendingCount} chờ duyệt</em>}
        </span>
        <small>{item.description}</small>
      </span>
      <span className="admin-control-module-arrow"><ArrowRight size={17} /></span>
    </Link>
  );
}

export default function AdminDashboard() {
  const { user, ctvLevel } = useAuth();
  const [pendingCount, setPendingCount] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAdminContributions({ status: 'PENDING' })
      .then((data) => setPendingCount(Array.isArray(data?.items) ? data.items.length : 0))
      .catch(() => setPendingCount(null))
      .finally(() => setLoading(false));
  }, []);

  const firstName = useMemo(() => {
    const value = String(user?.name || 'Admin').trim();
    return value.split(/\s+/)[0] || 'Admin';
  }, [user?.name]);

  const modules = useMemo(() => {
    if (user?.role === 'ADMIN') {
      return [...baseModules, ...ctvLevel2Modules, ...moderatorModules, ...adminModules];
    }
    if (user?.role === 'MODERATOR') {
      return [...baseModules, ...ctvLevel2Modules, ...moderatorModules];
    }
    if (user?.role === 'CTV' && ctvLevel >= 2) {
      return [...baseModules, ...ctvLevel2Modules];
    }
    return baseModules;
  }, [user?.role, ctvLevel]);

  const roleLabel = user?.role === 'CTV'
    ? 'CTV cấp ' + ctvLevel + ' · Trust ' + Number(user?.ctvTrustScore || 0)
    : user?.role || 'MODERATOR';

  return (
    <main className="admin-page admin-control-center page-container">
      <section className="admin-control-hero">
        <div className="admin-control-hero-copy">
          <span className="admin-control-kicker"><Sparkles size={14} /> HOLA MAPS CONTROL CENTER</span>
          <h1>Xin chào, {firstName}.</h1>
          <p>Quản lý dữ liệu bản đồ, cộng đồng và chất lượng dữ liệu Hola Maps theo đúng quyền của tài khoản.</p>
          <div className="admin-control-hero-meta">
            <span><ShieldCheck size={15} /> {roleLabel}</span>
            <span><Database size={15} /> Dữ liệu cộng đồng</span>
          </div>
        </div>

        <div className="admin-control-focus-card">
          <span className="admin-control-focus-icon"><ClipboardList size={23} /></span>
          <div><small>VIỆC CẦN XỬ LÝ</small><strong>{loading ? '…' : pendingCount ?? '—'}</strong><span>đóng góp đang chờ duyệt</span></div>
          <Link to="/admin/contributions" aria-label="Mở danh sách chờ duyệt"><ArrowRight size={18} /></Link>
        </div>
      </section>

      <section className="admin-control-overview">
        <article><span className="admin-overview-icon gold"><ClipboardList size={19} /></span><div><small>Hàng đợi kiểm duyệt</small><b>{loading ? '...' : pendingCount ?? '—'}</b></div><em>{Number(pendingCount) > 0 ? 'Cần xử lý' : 'Đã sạch'}</em></article>
        <article><span className="admin-overview-icon blue"><ShieldCheck size={19} /></span><div><small>Quyền truy cập</small><b>{roleLabel}</b></div><em>Đang hoạt động</em></article>
        <article><span className="admin-overview-icon green"><Users size={19} /></span><div><small>Nguồn dữ liệu</small><b>Community</b></div><em>CTV & User</em></article>
      </section>

      <section className="admin-control-workspace">
        <div className="admin-control-section-head">
          <div><span className="eyebrow">KHÔNG GIAN VẬN HÀNH</span><h2>Công cụ được cấp quyền</h2><p>Chỉ hiển thị module tài khoản này được phép thao tác.</p></div>
          <span className="admin-control-module-count"><LayoutDashboard size={15} /> {modules.length} module</span>
        </div>
        <div className="admin-control-module-grid">
          {modules.map((item) => <ModuleCard item={item} pendingCount={pendingCount} key={item.to} />)}
        </div>
      </section>
    </main>
  );
}

