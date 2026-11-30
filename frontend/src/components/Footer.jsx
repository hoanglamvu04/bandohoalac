import { ChevronDown, ExternalLink, Heart, MapPin, MessageCircle, UserRound, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useBrand } from '../context/BrandContext.jsx';
import { CORE_SERVICE_AREAS } from '../mapConfig.js';

const exploreLinks = [
  ['/map', 'Địa điểm'],
  ['/map', 'Bản đồ'],
  ['/dang-tin-bat-dong-san', 'Đăng tin bất động sản'],
  ['/contribute', 'Đóng góp địa điểm'],
  ['/leaderboard', 'Cộng đồng Explorer']
];
const supportLinks = [
  ['/gop-y', 'Gửi góp ý / báo lỗi'],
  ['/huong-dan', 'Hướng dẫn sử dụng'],
  ['/quy-dinh-cong-dong', 'Quy định cộng đồng'],
  ['/nguon-du-lieu', 'Nguồn dữ liệu'],
  ['/quyen-rieng-tu', 'Quyền riêng tư'],
  ['/dieu-khoan', 'Điều khoản sử dụng']
];

export default function Footer() {
  const { brand } = useBrand();
  return (
    <footer className="site-footer modern-footer reference-footer hola-footer-v13"
      style={{
        '--brand-footer-desktop-width': brand.footerLogoDesktopWidth + 'px',
        '--brand-footer-mobile-width': brand.footerLogoMobileWidth + 'px'
      }}>
      <div className="footer-columns">
        <div className="footer-brand">
          <Link className="footer-logo footer-logo-official" to="/" aria-label="Hola Maps">
            <img src={brand.footerLogoUrl} alt="Hola Maps" />
          </Link>
          <p>Bản đồ cộng đồng dành cho Hòa Lạc và 8 xã lân cận. Khám phá địa điểm, tuyến đường và cùng cập nhật dữ liệu địa phương.</p>
          <div className="footer-socials" aria-label="Kênh liên hệ Hola Maps">
            <a href="https://www.facebook.com/lamvudcba" target="_blank" rel="noreferrer"
              aria-label="Facebook cá nhân" title="Facebook cá nhân">
              <UserRound size={17} aria-hidden="true"/>Facebook
            </a>
            <a href="https://www.facebook.com/groups/1436045585156420" target="_blank" rel="noreferrer"
              aria-label="Nhóm Facebook Hola Maps" title="Nhóm Facebook">
              <UsersRound size={17} aria-hidden="true"/>Cộng đồng
            </a>
            <a href="https://zalo.me/0376531093" target="_blank" rel="noreferrer"
              aria-label="Zalo 0376531093" title="Zalo 0376531093">
              <MessageCircle size={17} aria-hidden="true"/>Zalo
            </a>
          </div>
        </div>
        <nav className="footer-column" aria-label="Khám phá">
          <h4>Khám phá</h4>
          {exploreLinks.map(([to,label]) => <Link key={label} to={to}>{label}</Link>)}
        </nav>
        <nav className="footer-column footer-contact-column" aria-label="Hỗ trợ và tin cậy">
          <h4>Hỗ trợ & tin cậy</h4>
          {supportLinks.map(([to,label]) => <Link key={to} to={to}>{label}</Link>)}
        </nav>
      </div>
      <details className="footer-coverage">
        <summary>
          <MapPin size={18} aria-hidden="true"/>
          <span>Phạm vi phục vụ · {CORE_SERVICE_AREAS.length} xã</span>
          <ChevronDown size={17} className="footer-coverage-arrow" aria-hidden="true"/>
        </summary>
        <div className="footer-tags">
          {CORE_SERVICE_AREAS.map(area => <span key={area}>{area}</span>)}
        </div>
      </details>
      <div className="footer-copy">
        <div className="footer-legal">
          <span>© {new Date().getFullYear()} HOLA Maps.</span>
          <span className="footer-developer">Phát triển bởi <a href="https://media.xspace.vn/" target="_blank" rel="noreferrer">Media X Space <ExternalLink size={12} aria-hidden="true"/></a></span>
        </div>
        <span className="footer-community-line"><Heart size={14} aria-hidden="true"/> Cùng xây dựng bản đồ Hòa Lạc tốt hơn mỗi ngày.</span>
      </div>
    </footer>
  );
}
