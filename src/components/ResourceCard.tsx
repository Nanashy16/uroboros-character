interface ResourceCardProps {
  title: string
  current: number
  maximum: number
  icon: string
  onChange: (value: number) => void
}

function ResourceCard({
  title,
  current,
  maximum,
  icon,
  onChange,
}: ResourceCardProps) {
  const percentage =
    maximum > 0
      ? Math.min(
          100,
          Math.max(0, (current / maximum) * 100),
        )
      : 0

  function changeResource(amount: number) {
    const newValue = Math.min(
      maximum,
      Math.max(0, current + amount),
    )

    onChange(newValue)
  }

  return (
    <article className="resource-card">
      <div className="resource-card-header">
        <span
          className="resource-icon"
          aria-hidden="true"
        >
          {icon}
        </span>

        <h3>{title}</h3>
      </div>

      <p className="resource-value">
        <strong>{current}</strong>
        <span> / {maximum}</span>
      </p>

      <div
        className="resource-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={maximum}
        aria-valuenow={current}
        aria-label={`${title}: ${current} de ${maximum}`}
      >
        <div
          className="resource-bar-fill"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div
        className="resource-controls"
        aria-label={`Modificar ${title}`}
      >
        <button
          type="button"
          onClick={() => changeResource(-5)}
        >
          -5
        </button>

        <button
          type="button"
          onClick={() => changeResource(-1)}
        >
          -1
        </button>

        <button
          type="button"
          onClick={() => changeResource(1)}
        >
          +1
        </button>

        <button
          type="button"
          onClick={() => changeResource(5)}
        >
          +5
        </button>
      </div>
    </article>
  )
}

export default ResourceCard