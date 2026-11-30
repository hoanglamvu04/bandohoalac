import { Link } from 'react-router-dom';
export default function AccountToolsFooter(){
  return <footer className="hm-account-tools-footer">
    <nav aria-label="Hỗ trợ tài khoản">
      <Link to="/huong-dan">Hướng dẫn</Link>
      <Link to="/gop-y">Góp ý / báo lỗi</Link>
      <Link to="/quyen-rieng-tu">Quyền riêng tư</Link>
      <Link to="/dieu-khoan">Điều khoản</Link>
    </nav>
    <span>© {new Date().getFullYear()} HOLA Maps · <Link to="/profile">Trang cá nhân</Link></span>
  </footer>;
}
