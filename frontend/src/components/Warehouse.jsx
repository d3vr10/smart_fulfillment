export default function Warehouse() {
  return (
    <div className="wharf" aria-hidden="true">
      <div className="cam">
        <img className="plate-interior" src="/portal/bay-open.jpg" alt="" />
      </div>
      <div className="doors">
        <div className="leaf leaf-l">
          <img src="/portal/bay-closed.jpg" alt="" />
        </div>
        <div className="leaf leaf-r">
          <img src="/portal/bay-closed.jpg" alt="" />
        </div>
      </div>
      <div className="wharf-vignette" />
    </div>
  );
}
