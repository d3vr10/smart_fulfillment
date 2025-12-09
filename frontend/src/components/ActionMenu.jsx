import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

export default function ActionMenu({ label, items }) {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onDoc(e) {
      if (!ref.current?.contains(e.target)) {
        setOpen(false);
        setSub(null);
      }
    }
    function onKey(e) {
      if (e.key === "Escape") {
        setOpen(false);
        setSub(null);
      }
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function close() {
    setOpen(false);
    setSub(null);
  }

  return (
    <div className={`row-menu ${open ? "open" : ""}`} ref={ref}>
      <button
        type="button"
        className="row-menu-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setSub(null);
        }}
      >
        {label}
        <span aria-hidden="true">▾</span>
      </button>
      {open ? (
        <div className="row-menu-panel" role="menu">
          {items.map((item) => {
            if (item.type === "group") {
              const shown = sub === item.id;
              return (
                <div key={item.id} className="row-menu-group">
                  <button
                    type="button"
                    className="row-menu-item has-sub"
                    onClick={() => setSub(shown ? null : item.id)}
                  >
                    {item.label}
                    <span aria-hidden="true">▸</span>
                  </button>
                  {shown
                    ? item.items.map((child) => (
                        <button
                          key={child.id}
                          type="button"
                          className="row-menu-item nested"
                          role="menuitem"
                          onClick={() => {
                            child.onClick?.();
                            close();
                          }}
                        >
                          {child.label}
                        </button>
                      ))
                    : null}
                </div>
              );
            }
            if (item.type === "link") {
              return (
                <Link
                  key={item.id}
                  className="row-menu-item"
                  role="menuitem"
                  to={item.to}
                  onClick={close}
                >
                  {item.label}
                </Link>
              );
            }
            if (item.type === "href") {
              return (
                <a
                  key={item.id}
                  className="row-menu-item"
                  role="menuitem"
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  onClick={close}
                >
                  {item.label}
                </a>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                className="row-menu-item"
                role="menuitem"
                onClick={() => {
                  item.onClick?.();
                  close();
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
