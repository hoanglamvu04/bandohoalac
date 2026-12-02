import { useLayoutEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Images, X } from 'lucide-react';

export default function PlaceImageViewer({name,images,index,onIndexChange,onClose,onImageError}){
  const dialogRef=useRef(null),closeRef=useRef(null),touch=useRef(null);
  const current=Math.max(0,Math.min(index,images.length-1));
  const url=images[current];
  useLayoutEffect(()=>{
    const dialog=dialogRef.current;
    const focused=document.activeElement;
    const previousOverflow=document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow='hidden';
    closeRef.current?.focus({preventScroll:true});
    return ()=>{
      if(dialog.open)dialog.close();
      document.body.style.overflow=previousOverflow;
      if(focused instanceof HTMLElement&&focused.isConnected)focused.focus({preventScroll:true});
    };
  },[]);
  function close(){
    if(dialogRef.current?.open)dialogRef.current.close();
    onClose();
  }
  function step(delta){
    if(images.length>1)onIndexChange((current+delta+images.length)%images.length);
  }
  function key(event){
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();step(event.key==='ArrowRight'?1:-1);
    }
  }
  function start(event){
    touch.current=event.touches.length===1?{x:event.touches[0].clientX,y:event.touches[0].clientY}:null;
  }
  function end(event){
    const initial=touch.current;touch.current=null;
    if(!initial||event.changedTouches.length!==1)return;
    const dx=event.changedTouches[0].clientX-initial.x,dy=event.changedTouches[0].clientY-initial.y;
    if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.4)step(dx<0?1:-1);
  }
  return <dialog ref={dialogRef} className="place-image-viewer" aria-label="Xem ảnh toàn màn hình"
    onCancel={e=>{e.preventDefault();close();}} onKeyDown={key}>
    <header className="piv-top">
      <div><strong>{name}</strong><span aria-live="polite">{images.length?current+1:0}/{images.length} ảnh</span></div>
      <button type="button" ref={closeRef} aria-label="Đóng xem ảnh" onClick={close}><X size={24}/></button>
    </header>
    <div className="piv-stage" onTouchStart={start} onTouchEnd={end} onTouchCancel={()=>{touch.current=null;}}>
      {url?<img key={url} src={url} alt={name+' - ảnh '+(current+1)} decoding="async" draggable={false}
        data-testid="place-fullscreen-image" onError={()=>onImageError(url)}/>:
        <div className="piv-empty" role="status"><Images size={32}/>Ảnh không còn khả dụng.</div>}
      {images.length>1&&<>
        <button type="button" className="piv-prev" aria-label="Ảnh trước" onClick={()=>step(-1)}><ChevronLeft size={27}/></button>
        <button type="button" className="piv-next" aria-label="Ảnh tiếp theo" onClick={()=>step(1)}><ChevronRight size={27}/></button>
      </>}
    </div>
    <footer className="piv-bottom">{images.length>1?'Vuốt trái hoặc phải để xem ảnh khác':'Chạm nút đóng để quay lại'}</footer>
  </dialog>;
}
