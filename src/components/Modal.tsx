import face from '../assets/face.jpg?inline';

export interface ModalProps {
  title: string;
  text: string;
  button: string;
  onOk: () => void;
  extra?: { label: string; onClick: () => void };
}

export function Modal({ title, text, button, onOk, extra }: ModalProps) {
  return (
    <div className="modal open" role="dialog" aria-modal="true" aria-label={title}>
      <div className="box">
        <img className="avatar" src={face} alt="" />
        <h3>{title}</h3>
        <p>{text}</p>
        <button className="big" onClick={onOk}>
          {button}
        </button>
        {extra && (
          <button className="big sec" onClick={extra.onClick}>
            {extra.label}
          </button>
        )}
      </div>
    </div>
  );
}
