import { BadgeCheck, Building2, MessageSquareWarning, ShieldCheck, Sparkles, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import '../form-experience-v12.css';
import AddPlace from '../components/AddPlace.jsx';

export default function Contribute() {
  return (
    <main className="contribute-page page-container">
      <section className="contribute-intro">
        <span className="eyebrow"><Sparkles size={15} /> HOLA MAPS COMMUNITY</span>
        <h1>Đóng góp địa điểm</h1>
        <p>Thông tin bạn gửi sẽ được kiểm tra trước khi xuất hiện công khai trên bản đồ.</p>
        <div className="contribute-points">
          <span><BadgeCheck size={17} /> Tối đa 20 điểm · Admin chấm theo chất lượng đóng góp</span>
          <span><ShieldCheck size={17} /> GPS chỉ dùng cho lần đóng góp này</span>
        </div>
      </section>

      <nav className="hm-form-related" aria-label="Các cách đóng góp khác">
        <Link to="/dang-tin-bat-dong-san"><Building2 size={21}/><span><b>Đăng tin bất động sản</b><small>Nhà đất bán hoặc cho thuê</small></span><ChevronRight size={17}/></Link>
        <Link to="/gop-y"><MessageSquareWarning size={21}/><span><b>Góp ý / báo lỗi</b><small>Giúp cải thiện bản đồ</small></span><ChevronRight size={17}/></Link>
      </nav>
      <AddPlace />
    </main>
  );
}
