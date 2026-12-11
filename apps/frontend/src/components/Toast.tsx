import { Icon } from './Icon'

interface ToastProps {
  message: string
}

export function Toast({ message }: ToastProps) {
  return (
    <div className="toast" role="status">
      <span className="toast-icon">
        <Icon name="check" size={14} />
      </span>
      {message}
    </div>
  )
}
