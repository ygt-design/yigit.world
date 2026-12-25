import { useState, useLayoutEffect, useRef } from 'react'
import styled from 'styled-components'
import { Grid, GridCell, GRID } from '../../grid/index.js'
import Label from '../label/Label.jsx'
import MobileAbout from '../mobileAbout/MobileAbout.jsx'
import { projectSlug } from '../../arena/index.js'
import useArenaProjects from '../../arena/useArenaProjects.js'

// Labels that can be on screen when the page opens (two rows on desktop).
const PRIORITY_LABELS = 4

const LabelArea = styled(Grid)`
  padding-top: 120px;
  padding-bottom: 120px;

  @media ${GRID.MEDIA_TABLET} {
    padding-top: 100px;
    padding-bottom: 100px;
  }

  @media ${GRID.MEDIA_MOBILE} {
    padding-top: 80px;
    padding-bottom: 80px;
  }
`

const LabelColumns = styled(GridCell)`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  justify-items: center;
  column-gap: ${GRID.GAP};
  row-gap: 200px;

  @media ${GRID.MEDIA_TABLET} {
    column-gap: ${GRID.GAP_TABLET};
  }

  @media ${GRID.MEDIA_MOBILE} {
    grid-template-columns: 1fr;
    row-gap: 150px;
  }
`

const labelScale = (width) => Math.min(0.8, width / 420)

const cellObserver =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver((entries) => {
        entries.forEach((entry) => {
          entry.target.style.setProperty(
            '--label-scale',
            labelScale(entry.contentRect.width),
          )
        })
      })

const observeCell = (node) => {
  if (!node) return undefined
  node.style.setProperty('--label-scale', labelScale(node.clientWidth))
  cellObserver?.observe(node)
  return () => cellObserver?.unobserve(node)
}

const LabelCell = styled.div`
  display: flex;
  justify-content: center;
  align-items: flex-start;
  width: 100%;

  .label-wrapper {
    height: calc(var(--label-footprint, 410px) * var(--label-scale, 0.8));
    align-items: flex-start;
  }

  .label-stage {
    transform: scale(var(--label-scale, 0.8))
      translateX(min(0px, calc((280px - min(350px, 50vw + 100px)) / 2)));
    transform-origin: var(--pin-x) top;
  }
`

const StatusText = styled.p`
  grid-column: 1 / -1;
  font-family: var(--font-display);
  font-optical-sizing: auto;
  text-transform: uppercase;
  text-align: center;
  color: #131313;
`

const MobileAboutCell = styled(GridCell)`
  display: none;

  @media ${GRID.MEDIA_MOBILE} {
    display: block;
    margin-bottom: 2.5rem;
  }
`

// A real link, so keyboards, search engines and AI agents can find and open the
// project. A plain click falls through to the label's own onClick.
const TitleLink = styled.a`
  &&,
  &&:link,
  &&:visited {
    color: inherit;
    text-decoration: none;
  }
`

function handleTitleClick(e) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) e.stopPropagation()
  else e.preventDefault()
}

function LabelFront({ title, tags, href }) {
  return (
    <>
      <ul className="label-front-top" aria-label="Skills">
        {tags.map((tag) => (
          <li key={tag}>{tag}</li>
        ))}
      </ul>
      <div className="label-front-bottom">
        <span>
          <TitleLink href={href} draggable={false} onClick={handleTitleClick}>
            {title}
          </TitleLink>
        </span>
      </div>
    </>
  )
}

export default function ArenaLabels({
  onSelect,
  onReady,
  allTags = [],
  selectedTags = [],
  onToggleTag,
  onClearTags,
  onReadManifesto,
}) {
  const { items, status } = useArenaProjects()
  const [footprints, setFootprints] = useState({})

  const onReadyRef = useRef(onReady)
  useLayoutEffect(() => {
    onReadyRef.current = onReady
  })

  // Before paint: this fills in the tag list above the labels on mobile, which
  // would otherwise push them down after they were first drawn.
  useLayoutEffect(() => {
    if (status === 'ready') onReadyRef.current?.(items)
    else if (status === 'error') onReadyRef.current?.()
  }, [items, status])

  const selectedLower = selectedTags.map((t) => t.toLowerCase())
  const visibleItems =
    selectedLower.length === 0
      ? items
      : items.filter((item) => {
          const itemTags = (item.tags ?? []).map((t) => t.toLowerCase())
          return selectedLower.some((t) => itemTags.includes(t))
        })

  return (
    <LabelArea as="section">
      <MobileAboutCell>
        <MobileAbout
          tags={allTags}
          selectedTags={selectedTags}
          onToggleTag={onToggleTag}
          onClearTags={onClearTags}
          onReadManifesto={onReadManifesto}
        />
      </MobileAboutCell>
      <LabelColumns>
        {status === 'error' && items.length === 0 && (
          <StatusText>Couldn’t load channels.</StatusText>
        )}
        {status === 'ready' && visibleItems.length === 0 && (
          <StatusText>No projects match the selected tags.</StatusText>
        )}
        {visibleItems.map((item, i) => (
          <LabelCell
            key={item.id}
            ref={observeCell}
            style={
              footprints[item.id]
                ? { '--label-footprint': `${footprints[item.id]}px` }
                : undefined
            }
          >
            <Label
              backgroundImage={item.image}
              backgroundPoster={item.poster}
              backStack={item.backStack}
              priority={i < PRIORITY_LABELS}
              onFootprint={(px) =>
                setFootprints((prev) =>
                  px > (prev[item.id] ?? 0) ? { ...prev, [item.id]: px } : prev,
                )
              }
              onClick={() =>
                onSelect?.({
                  id: item.id,
                  slug: item.slug,
                  title: item.title,
                  tags: item.tags,
                })
              }
            >
              <LabelFront
                title={item.title}
                tags={item.tags}
                href={`/?project=${encodeURIComponent(projectSlug(item))}`}
              />
            </Label>
          </LabelCell>
        ))}
      </LabelColumns>
    </LabelArea>
  )
}
