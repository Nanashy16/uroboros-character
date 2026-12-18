import type { Attribute } from '../domain/uroboros/attributes'

interface AttributeCardProps {
  name: string
  attribute: Attribute
}

function AttributeCard({
  name,
  attribute,
}: AttributeCardProps) {
  return (
    <article className="attribute-card">
      <div className="attribute-header">
        <h3>{name}</h3>

        <span className="attribute-value">
          {attribute.value}
        </span>
      </div>

      <div className="skills-list">
        {attribute.skills.map((skill) => (
          <div
            className="skill-row"
            key={skill.id}
          >
            <span>{skill.name}</span>

            <strong>{skill.value}</strong>
          </div>
        ))}
      </div>
    </article>
  )
}

export default AttributeCard