import { Building2, Gift, Target, Trophy, UsersRound } from 'lucide-react';
import { NavLink } from 'react-router-dom';
const items=[
  ['/doi-tac','Đối tác',Building2],
  ['/cong-tac-vien','Cộng tác viên',UsersRound],
  ['/missions','Nhiệm vụ',Target],
  ['/rewards','Ưu đãi',Gift],
  ['/leaderboard','Xếp hạng',Trophy]
];
export default function ProgramNavigation(){
  return <nav className="hm-program-nav" aria-label="Hệ sinh thái HOLA Maps">
    {items.map(([to,label,Icon])=><NavLink key={to} to={to} end><Icon size={19} aria-hidden="true"/><span>{label}</span></NavLink>)}
  </nav>;
}
