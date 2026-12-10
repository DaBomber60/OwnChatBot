import { useRef, useState } from 'react';
import useSWR from 'swr';
import Head from 'next/head';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import {
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { fetcher } from '../../lib/fetcher';
import type { Character, CharacterGroup } from '../../types/models';
import { renderMultiline } from '../../components/RenderMultiline';
import { useClickOutside } from '../../hooks/useClickOutside';
import { PageHeader } from '../../components/PageHeader';
import { SeasonalCap } from '../../components/SeasonalTheme';
import { Modal } from '../../components/Modal';
import { useToast } from '../../components/ToastProvider';
import { DropdownMenu, DropdownMenuItem, DropdownMenuDivider, ConfirmDeleteItem } from '../../components/DropdownMenu';
import { CharacterLorebooksField, type CharacterLorebooksFieldHandle } from '../../components/CharacterLorebooksField';
import { Avatar } from '../../components/Avatar';
import { AvatarEditor } from '../../components/AvatarEditor';
import { characterAvatarUrl, groupAvatarUrl } from '../../lib/avatar';

// Utility to get preview text for character cards
function getCharacterPreview(character: Character): { text: string; label: string } | null {
  // If there's a bio, use it
  if (character.bio && character.bio.trim()) {
    const text = character.bio.length > 120 ? character.bio.substring(0, 120) + '...' : character.bio;
    return { text, label: 'Bio' };
  }
  
  // If no bio, use personality
  if (character.personality && character.personality.trim()) {
    const text = character.personality.length > 120 ? character.personality.substring(0, 120) + '...' : character.personality;
    return { text, label: 'Personality' };
  }
  
  // If no bio or personality, use scenario
  if (character.scenario && character.scenario.trim()) {
    const text = character.scenario.length > 120 ? character.scenario.substring(0, 120) + '...' : character.scenario;
    return { text, label: 'Scenario' };
  }
  
  return null;
}

// Sortable Character Card Component with dnd-kit
function SortableCharacterCard({ 
  character, 
  expandedId, 
  setExpandedId, 
  editingId, 
  setEditingId,
  editName,
  setEditName,
  editProfileName,
  setEditProfileName,
  editBio,
  setEditBio,
  editScenario,
  setEditScenario,
  editPersonality,
  setEditPersonality,
  editFirstMessage,
  setEditFirstMessage,
  editExampleDialogue,
  setEditExampleDialogue,
  editGroupId,
  setEditGroupId,
  groups,
  openMenuId,
  setOpenMenuId,
  confirmDeleteId,
  setConfirmDeleteId,
  onClone,
  onDelete,
  onMove,
  mutate,
  closeMenu,
  disableDrag = false,
  selectMode = false,
  isSelected = false,
  onToggleSelect,
  onEditPicture
}: {
  character: Character;
  expandedId: number | null;
  setExpandedId: (id: number | null) => void;
  editingId: number | null;
  setEditingId: (id: number | null) => void;
  editName: string;
  setEditName: (name: string) => void;
  editProfileName: string;
  setEditProfileName: (name: string) => void;
  editBio: string;
  setEditBio: (bio: string) => void;
  editScenario: string;
  setEditScenario: (scenario: string) => void;
  editPersonality: string;
  setEditPersonality: (personality: string) => void;
  editFirstMessage: string;
  setEditFirstMessage: (message: string) => void;
  editExampleDialogue: string;
  setEditExampleDialogue: (dialogue: string) => void;
  editGroupId: number | null;
  setEditGroupId: (id: number | null) => void;
  groups: CharacterGroup[];
  openMenuId: number | string | null;
  setOpenMenuId: (id: number | string | null) => void;
  confirmDeleteId: number | null;
  setConfirmDeleteId: (id: number | null) => void;
  onClone: (character: Character) => void;
  onDelete: (id: number) => void;
  onMove: (characterId: number, groupId: number | null) => void;
  mutate: () => void;
  closeMenu: () => void;
  disableDrag?: boolean;
  selectMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (id: number) => void;
  onEditPicture: (character: Character) => void;
}) {
  const [showMoveSubmenu, setShowMoveSubmenu] = useState(false);
  const loreFieldRef = useRef<CharacterLorebooksFieldHandle>(null);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `character-${character.id}`,
    disabled: editingId === character.id || disableDrag || selectMode,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const toggleMenu = (characterId: number) => {
    if (openMenuId === characterId) {
      setShowMoveSubmenu(false);
      setOpenMenuId(null);
    } else {
      setShowMoveSubmenu(false);
      setOpenMenuId(characterId);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      className={`card character-card ${editingId !== character.id ? 'cursor-pointer' : ''} ${isDragging ? 'shadow-lg z-50' : ''}${selectMode && isSelected ? ' select-item--selected' : ''}`}
      onClick={
        selectMode
          ? () => onToggleSelect?.(character.id)
          : editingId !== character.id
            ? () => setExpandedId(expandedId === character.id ? null : character.id)
            : undefined
      }
    >
      <div className="flex items-start justify-between character-card-head">
        {selectMode && (
          <input
            type="checkbox"
            className="form-checkbox mt-2 character-card-check"
            checked={isSelected}
            onChange={() => onToggleSelect?.(character.id)}
            onClick={e => e.stopPropagation()}
            aria-label={`Select ${character.name}`}
          />
        )}
        <div className="flex-1 min-w-0 character-card-main">
          <div className="flex items-center gap-2 character-card-identity">
            {!disableDrag && !selectMode && (
              <div
                className="cursor-grab hover:cursor-grabbing text-gray-400 hover:text-gray-600 character-card-handle"
                style={{
                  // Keep original visual size - just like before
                  padding: '4px',
                  position: 'relative',
                  fontSize: '12px',
                  lineHeight: '1',
                  userSelect: 'none'
                }}
                onClick={(e) => e.stopPropagation()}
                title="Drag to move"
              >
                {/* Large invisible touch target that extends beyond the visual element */}
                <div
                  {...(listeners as any)}
                  style={{
                    position: 'absolute',
                    top: '-16px',    // Extend 16px above
                    left: '-16px',   // Extend 16px to the left
                    right: '-16px',  // Extend 16px to the right
                    bottom: '-16px', // Extend 16px below
                    cursor: 'grab',
                    zIndex: 1
                  }}
                />
                ⋮⋮
              </div>
            )}
            <Avatar
              name={character.name}
              src={characterAvatarUrl(character)}
              size="3rem"
              className="character-card-avatar"
            />
            <div className="flex-1 min-w-0 character-card-text">
              <h3 className="text-lg font-semibold text-primary character-card-name">{character.name}</h3>
              {character.profileName && (
                <p className="text-sm text-secondary italic character-card-profile" style={{ marginTop: '-1rem', marginBottom: '-0.25rem' }}>{character.profileName}</p>
              )}
              {(() => {
                const preview = getCharacterPreview(character);
                if (preview) {
                  return (
                    <div className="character-card-preview" style={{ marginTop: '0.5rem' }}>
                      <span className="text-s font-medium text-accent uppercase tracking-wide">
                        {preview.label}
                      </span>
                      <p className="text-base text-muted" style={{ 
                        fontStyle: 'normal',
                        lineHeight: '1.3',
                        color: 'var(--text-secondary)',
                        marginTop: '0.125rem',
                        marginBottom: '0.125rem'
                      }}>
                        {preview.text}
                      </p>
                    </div>
                  );
                }
                return null;
              })()}
            </div>
          </div>
        </div>
        <div className="flex gap-4 character-card-menu" onClick={(e) => e.stopPropagation()}>
          {!selectMode && (
          <DropdownMenu
            entityId={character.id}
            isOpen={openMenuId === character.id}
            onToggle={() => toggleMenu(character.id)}
            onClose={() => { setShowMoveSubmenu(false); closeMenu(); }}
          >
            {showMoveSubmenu ? (
              <>
                <DropdownMenuItem
                  icon="←"
                  label="Back"
                  onClick={() => setShowMoveSubmenu(false)}
                />
                <DropdownMenuDivider />
                {(character.groupId ?? null) !== null && (
                  <DropdownMenuItem
                    icon="✕"
                    label="Ungroup"
                    onClick={() => {
                      onMove(character.id, null);
                      setShowMoveSubmenu(false);
                      closeMenu();
                    }}
                  />
                )}
                {groups.filter(g => g.id !== character.groupId).length === 0 && (character.groupId ?? null) === null ? (
                  <DropdownMenuItem
                    icon="ℹ️"
                    label="No other groups"
                    onClick={() => {}}
                    disabled
                  />
                ) : (
                  groups
                    .filter(g => g.id !== character.groupId)
                    .map(g => (
                      <DropdownMenuItem
                        key={g.id}
                        icon="●"
                        label={g.name}
                        onClick={() => {
                          onMove(character.id, g.id);
                          setShowMoveSubmenu(false);
                          closeMenu();
                        }}
                      />
                    ))
                )}
              </>
            ) : (
              <>
                <DropdownMenuItem
                  icon="✏️"
                  label="Edit Character"
                  onClick={() => {
                    setEditingId(character.id);
                    setEditName(character.name);
                    setEditProfileName(character.profileName || '');
                    setEditBio(character.bio || '');
                    setEditScenario(character.scenario || '');
                    setEditPersonality(character.personality || '');
                    setEditFirstMessage(character.firstMessage || '');
                    setEditExampleDialogue(character.exampleDialogue || '');
                    setEditGroupId(character.groupId ?? null);
                    closeMenu();
                  }}
                />
                <DropdownMenuItem
                  icon="🖼️"
                  label={character.avatarUpdatedAt ? 'Change Picture' : 'Add Picture'}
                  onClick={() => { onEditPicture(character); closeMenu(); }}
                />
                <DropdownMenuItem
                  icon="📂"
                  label="Move to group…"
                  onClick={() => setShowMoveSubmenu(true)}
                />
                <DropdownMenuItem
                  icon="📋"
                  label="Clone Character"
                  onClick={() => onClone(character)}
                />
                <DropdownMenuDivider />
                <ConfirmDeleteItem
                  label="Delete Character"
                  isConfirming={confirmDeleteId === character.id}
                  onRequestDelete={() => setConfirmDeleteId(character.id)}
                  onConfirm={() => onDelete(character.id)}
                  onCancel={() => {
                    setConfirmDeleteId(null);
                    closeMenu();
                  }}
                />
              </>
            )}
          </DropdownMenu>
          )}
        </div>
      </div>
      
      {/* Full content when expanded or editing */}
      {(expandedId === character.id || editingId === character.id) && (
        <div style={{ marginTop: '0.25rem', marginBottom: '0', paddingBottom: '0' }}>
          {editingId === character.id ? (
            <form onSubmit={async (e) => {
              e.preventDefault();
              await fetch(`/api/characters/${character.id}`, {
                method: 'PUT',
                headers: {'Content-Type':'application/json'},
                body: JSON.stringify({
                  name: editName,
                  // Send empty strings instead of null; backend schema normalizes
                  profileName: editProfileName || '',
                  bio: editBio || '',
                  scenario: editScenario, personality: editPersonality,
                  firstMessage: editFirstMessage, exampleDialogue: editExampleDialogue,
                  groupId: editGroupId
                })
              });
              // Keep the editor open if the lorebook defaults failed to save (the field shows a toast).
              const loreSaved = await loreFieldRef.current?.save() ?? true;
              if (loreSaved) setEditingId(null);
              mutate();
            }}>
              <div className="grid grid-cols-1 gap-2">
                <div className="form-group">
                  <span className="form-label">Picture</span>
                  <div className="flex items-center gap-3">
                    <Avatar name={editName || character.name} src={characterAvatarUrl(character)} size="3.5rem" />
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => onEditPicture(character)}>
                      {character.avatarUpdatedAt ? 'Change picture' : 'Add picture'}
                    </button>
                  </div>
                  <small className="text-xs text-muted mt-1">
                    Saved as soon as you choose it. Without a picture, the character&apos;s group picture is used, then initials.
                  </small>
                </div>
                <div className="form-group">
                  <label className="form-label">Name</label>
                  <input 
                    className="form-input"
                    value={editName} 
                    onChange={e => setEditName(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Profile Name (Optional)</label>
                  <input 
                    className="form-input"
                    value={editProfileName} 
                    onChange={e => setEditProfileName(e.target.value)}
                    placeholder="Display name for menus and selection (optional)"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Bio (Optional)</label>
                  <textarea 
                    className="form-textarea"
                    value={editBio} 
                    onChange={e => setEditBio(e.target.value)}
                    placeholder="Brief description to help identify this character..."
                    rows={2}
                  />
                  <small className="text-xs text-muted mt-1">Personal notes about this character - not sent to AI</small>
                </div>
                <div className="form-group">
                  <label className="form-label">Group</label>
                  <select
                    className="form-input"
                    value={editGroupId ?? ''}
                    onChange={e => setEditGroupId(e.target.value ? parseInt(e.target.value) : null)}
                  >
                    <option value="">No Group</option>
                    {groups.map(group => (
                      <option key={group.id} value={group.id}>{group.name}</option>
                    ))}
                  </select>
                  <small className="text-xs text-muted mt-1">Move this character to a different group, or remove it from its group.</small>
                </div>
                <div className="form-group">
                  <label className="form-label">Scenario</label>
                  <textarea 
                    className="form-textarea"
                    value={editScenario} 
                    onChange={e => setEditScenario(e.target.value)}
                    rows={3}
                    placeholder="Describe the setting and context..."
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Personality</label>
                  <textarea 
                    className="form-textarea"
                    value={editPersonality} 
                    onChange={e => setEditPersonality(e.target.value)}
                    rows={3}
                    placeholder="Describe personality traits, quirks, and behavior..."
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">First Message</label>
                  <textarea 
                    className="form-textarea"
                    value={editFirstMessage} 
                    onChange={e => setEditFirstMessage(e.target.value)}
                    rows={3}
                    placeholder="The character's opening message..."
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Example Dialogue</label>
                  <textarea 
                    className="form-textarea"
                    value={editExampleDialogue} 
                    onChange={e => setEditExampleDialogue(e.target.value)}
                    rows={4}
                    placeholder="Sample conversation showing the character's speaking style..."
                  />
                </div>
                <CharacterLorebooksField ref={loreFieldRef} characterId={character.id} />
              </div>
              <div className="flex flex-col sm:flex-row gap-3 mt-2">
                <button type="submit" className="btn btn-primary">Save Changes</button>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setEditingId(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : expandedId === character.id ? (
            <div style={{ paddingBottom: '0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <div className="character-section" style={{ marginBottom: '0' }}>
                <h4 className="character-section-title" style={{ marginBottom: '0.125rem' }}>Scenario</h4>
                <div className="character-section-content">
                  {renderMultiline(character.scenario || '')}
                </div>
              </div>
              
              <div className="character-section" style={{ marginBottom: '0' }}>
                <h4 className="character-section-title" style={{ marginBottom: '0.125rem' }}>Personality</h4>
                <div className="character-section-content">
                  {renderMultiline(character.personality || '')}
                </div>
              </div>
              
              <div className="character-section" style={{ marginBottom: '0' }}>
                <h4 className="character-section-title" style={{ marginBottom: '0.125rem' }}>First Message</h4>
                <div className="character-section-content">
                  {renderMultiline(character.firstMessage || '')}
                </div>
              </div>
              
              <div className="character-section" style={{ marginBottom: '0' }}>
                <h4 className="character-section-title" style={{ marginBottom: '0.125rem' }}>Example Dialogue</h4>
                <div className="character-section-content">
                  {renderMultiline(character.exampleDialogue || '')}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

// Droppable Area Component for dnd-kit
function DroppableArea({ 
  id, 
  children, 
  className = '',
  style = {}
}: { 
  id: string; 
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: id,
  });

  return (
    <div
      ref={setNodeRef}
      id={id}
      className={className}
      style={{
        ...style,
        backgroundColor: isOver ? 'rgba(139, 92, 246, 0.1)' : undefined,
        borderColor: isOver ? 'var(--border-accent)' : undefined,
        transition: 'all 0.2s ease'
      }}
    >
      {children}
    </div>
  );
}

export default function CharactersPage() {
  const { showToast } = useToast();
  const { data: chars, error, mutate } = useSWR<Character[]>('/api/characters', fetcher);
  const { data: groups, error: groupsError, mutate: mutateGroups } = useSWR<CharacterGroup[]>('/api/character-groups', fetcher);
  
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [profileName, setProfileName] = useState('');
  const [bio, setBio] = useState('');
  const [scenario, setScenario] = useState('');
  const [personality, setPersonality] = useState('');
  const [firstMessage, setFirstMessage] = useState('');
  const [exampleDialogue, setExampleDialogue] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  // Character being cloned into the create form, so its picture can be copied on save
  const [cloneSource, setCloneSource] = useState<Character | null>(null);
  const [copyClonePicture, setCopyClonePicture] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editProfileName, setEditProfileName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editScenario, setEditScenario] = useState('');
  const [editPersonality, setEditPersonality] = useState('');
  const [editFirstMessage, setEditFirstMessage] = useState('');
  const [editExampleDialogue, setEditExampleDialogue] = useState('');
  const [editGroupId, setEditGroupId] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [pictureTarget, setPictureTarget] = useState<
    { kind: 'character'; character: Character } | { kind: 'group'; group: CharacterGroup } | null
  >(null);
  const editCharacterPicture = (character: Character) => setPictureTarget({ kind: 'character', character });
  // Integrated generation mode state
  const [isGeneratingMode, setIsGeneratingMode] = useState(false);
  // generationPhase: 'input' => only show minimal fields + description + sliders; 'generated' => show full character fields
  const [generationPhase, setGenerationPhase] = useState<'input' | 'generated'>('input');
  const [genDescription, setGenDescription] = useState('');
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [genPerspective, setGenPerspective] = useState<'first' | 'third'>('third');
  // global dev mode (from settings)
  const { data: settingsData } = useSWR<Record<string,string> | null>('/api/settings', (url: string) => fetch(url).then(r=>r.json()).catch(()=>null));
  const devMode = settingsData?.devMode === 'true';

  const toggleSelected = (characterId: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(characterId)) {
        next.delete(characterId);
      } else {
        next.add(characterId);
      }
      return next;
    });
  };

  const toggleSelectAllFor = (list: Character[]) => {
    const allSelected = list.length > 0 && list.every(c => selectedIds.has(c.id));
    setSelectedIds(prev => {
      const next = new Set(prev);
      list.forEach(c => (allSelected ? next.delete(c.id) : next.add(c.id)));
      return next;
    });
  };

  const enterSelectMode = () => {
    setExpandedId(null);
    setEditingId(null);
    setSelectMode(true);
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const bulkDeleteSelected = async () => {
    setBulkDeleting(true);
    try {
      const res = await fetch('/api/characters/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selectedIds) })
      });
      if (!res.ok) throw new Error('Bulk delete failed');
      await mutate();
      setShowBulkDeleteModal(false);
      exitSelectMode();
    } catch (err) {
      console.error('Error deleting characters:', err);
      showToast('Could not delete the selected characters. Please try again.', 'error');
    } finally {
      setBulkDeleting(false);
    }
  };
  // Show / hide advanced sliders
  const [showAdvanced, setShowAdvanced] = useState(false);
  type SliderConfig = { label: string; key: string; help: string; category: string; advanced?: boolean };
  const sliderConfigs: SliderConfig[] = [
    // Personality
    { key: 'Temper', label: 'Temper', help: 'Low → calm | High → volatile', category: 'Personality' },
  { key: 'Sensuality', label: 'Sensuality', help: 'Low → reserved | High → flirtatious', category: 'Personality' },
    { key: 'Empathy', label: 'Empathy', help: 'Low → indifferent | High → emotionally attuned', category: 'Personality' },
    { key: 'Humor', label: 'Humor', help: 'Low → serious | High → playful / jokey', category: 'Personality' },
    { key: 'Confidence', label: 'Confidence', help: 'Low → timid | High → bold / assertive', category: 'Personality' },
  { key: 'Height', label: 'Height', help: 'Low → shorter | High → taller (perceived)', category: 'Personality' },
  { key: 'Build', label: 'Build', help: 'Low → lean | High → robust', category: 'Personality' },
  { key: 'AgeAppearance', label: 'Age Appearance', help: 'Low → youthful | High → aged', category: 'Personality', advanced: true },
  { key: 'Exoticism', label: 'Exoticism', help: 'Low → familiar | High → highly exotic', category: 'Personality', advanced: true },
  { key: 'Ruggedness', label: 'Ruggedness', help: 'Low → refined / polished | High → weathered / rugged', category: 'Personality', advanced: true },
  { key: 'Allure', label: 'Allure', help: 'Low → subtle presence | High → highly alluring', category: 'Personality', advanced: true },
    // Personality (Core Additions)
  { key: 'Creativity', label: 'Creativity', help: 'Low → literal / conventional | High → imaginative / unconventional', category: 'Personality', advanced: true },
  { key: 'Discipline', label: 'Discipline', help: 'Low → impulsive / spontaneous | High → structured / self-controlled', category: 'Personality', advanced: true },
    { key: 'Morality', label: 'Morality', help: 'Low → flexible / amoral | High → principled / value-driven', category: 'Personality' },
    { key: 'Dominance', label: 'Dominance', help: 'Low → deferential | High → commanding / leading', category: 'Personality' },
  { key: 'CuriosityTrait', label: 'Curiosity (Trait)', help: 'Low → disinterested | High → probing / investigative', category: 'Personality', advanced: true },
  // Personality (Advanced)
  { key: 'EmotionalStability', label: 'Emotional Stability', help: 'Low → reactive | High → steady / resilient', category: 'Personality', advanced: true },
  { key: 'Trust', label: 'Trust', help: 'Low → guarded / suspicious | High → open / trusting', category: 'Personality', advanced: true },
    // Scenario
    { key: 'Emotional', label: 'Emotional', help: 'Low → subdued | High → intense', category: 'Scenario' },
    { key: 'Mystery', label: 'Mystery', help: 'Low → straightforward | High → mysterious / enigmatic', category: 'Scenario' },
    { key: 'Danger', label: 'Danger', help: 'Low → safe | High → dangerous / high risk', category: 'Scenario' },
    { key: 'Fantasy', label: 'Fantasy', help: 'Low → realistic | High → highly fantastical', category: 'Scenario' },
    // Scenario (Core Additions)
  { key: 'TechnologyLevel', label: 'Technology Level', help: 'Low → pre-industrial | High → advanced / futuristic', category: 'Scenario', advanced: true },
  { key: 'SocialTension', label: 'Social Tension', help: 'Low → harmonious | High → fractious / conflict-laden', category: 'Scenario', advanced: true },
    { key: 'RomanceLevel', label: 'Romance Level', help: 'Low → non-romantic | High → romance-forward', category: 'Scenario' },
  { key: 'Scale', label: 'Scale', help: 'Low → intimate / local | High → epic / sprawling', category: 'Scenario', advanced: true },
    { key: 'Stability', label: 'Stability', help: 'Low → chaotic / volatile | High → orderly / stable', category: 'Scenario' },
  // Scenario (Advanced)
  { key: 'ResourceScarcity', label: 'Resource Scarcity', help: 'Low → abundance | High → scarcity / deprivation', category: 'Scenario', advanced: true },
  { key: 'SupernaturalPresence', label: 'Supernatural Presence', help: 'Low → absent | High → pervasive / dominant', category: 'Scenario', advanced: true },
    // Writing Style
    { key: 'Formality', label: 'Formality', help: 'Low → casual | High → formal', category: 'Writing' },
    { key: 'Verbosity', label: 'Verbosity', help: 'Low → concise | High → descriptive', category: 'Writing' },
    { key: 'Poetic', label: 'Poetic', help: 'Low → plain | High → lyrical / poetic', category: 'Writing' },
    { key: 'Sarcasm', label: 'Sarcasm', help: 'Low → sincere | High → sarcastic / ironic', category: 'Writing' },
    // Writing Style (Core Additions)
    { key: 'DescriptiveFocus', label: 'Descriptive Focus', help: 'Low → minimal detail | High → rich sensory detail', category: 'Writing' },
    { key: 'Pacing', label: 'Pacing', help: 'Low → slow / reflective | High → brisk / energetic', category: 'Writing' },
    { key: 'Intensity', label: 'Intensity', help: 'Low → mellow | High → dramatic / heightened', category: 'Writing' },
  { key: 'FigurativeDensity', label: 'Figurative Density', help: 'Low → literal | High → metaphor-rich', category: 'Writing', advanced: true },
  { key: 'Technicality', label: 'Technicality', help: 'Low → layman terms | High → specialized jargon', category: 'Writing', advanced: true },
  // Writing Style (Advanced)
  { key: 'ParentheticalAsides', label: 'Parenthetical Asides', help: 'Low → none | High → frequent aside comments', category: 'Writing', advanced: true },
  { key: 'DialogueRatio', label: 'Dialogue Ratio', help: 'Low → mostly narration | High → mostly dialogue', category: 'Writing', advanced: true },
    // Initial Message
    { key: 'Warmth', label: 'Warmth', help: 'Low → cold / distant | High → warm / friendly', category: 'Initial' },
    { key: 'Curiosity', label: 'Curiosity', help: 'Low → minimal interest | High → highly curious', category: 'Initial' },
    { key: 'Urgency', label: 'Urgency', help: 'Low → relaxed | High → urgent / pressing', category: 'Initial' },
  { key: 'Playfulness', label: 'Playfulness', help: 'Low → serious | High → playful / whimsical', category: 'Initial' },
  // Initial Message (Core Additions)
    { key: 'Directness', label: 'Directness', help: 'Low → indirect / oblique | High → straightforward', category: 'Initial' },
  { key: 'ExpositionDensity', label: 'Exposition Density', help: 'Low → minimal setup | High → heavy background info', category: 'Initial', advanced: true },
  { key: 'IntrigueHook', label: 'Intrigue Hook', help: 'Low → plain greeting | High → strong narrative hook', category: 'Initial', advanced: true },
  { key: 'Guidance', label: 'Guidance', help: 'Low → user-led | High → assistant-led direction', category: 'Initial', advanced: true },
  { key: 'PersonalAddress', label: 'Personal Address', help: 'Low → generic references | High → personalized “you” focus', category: 'Initial', advanced: true },
    // Initial Message (Advanced)
  { key: 'TeaseFactor', label: 'Tease Factor', help: 'Low → earnest | High → teasing / provocative', category: 'Initial', advanced: true },
  { key: 'QuestionDensity', label: 'Question Density', help: 'Low → no questions | High → many probing questions', category: 'Initial', advanced: true }
  ];
  const [sliderValues, setSliderValues] = useState<Record<string, { value: number; auto: boolean }>>(() => {
    const obj: Record<string, { value: number; auto: boolean }> = {};
    // All sliders start as auto per new requirement
    sliderConfigs.forEach(cfg => { obj[cfg.key] = { value: 50, auto: true }; });
    return obj;
  });

  const resetGenerationMode = () => {
    setIsGeneratingMode(false);
    setGenerationPhase('input');
    setGenDescription('');
    setGenError(null);
    setGenLoading(false);
    setGenPerspective('first');
    setSliderValues(prev => {
      const obj: Record<string, { value: number; auto: boolean }> = {};
      Object.keys(prev).forEach(k => {
        const cfg = sliderConfigs.find(s => s.key === k);
        obj[k] = { value: 50, auto: cfg?.advanced ? true : false };
      });
      return obj;
    });
  };

  // Versioning / Save & Regenerate state & helpers
  const [savingVariant, setSavingVariant] = useState(false);
  const computeNextVersionProfileName = (current: string): string => {
    const trimmed = (current || '').trim();
    if (!trimmed) {
      const base = name.trim() || 'Character';
      return `${base} - Version 2`;
    }
    if (/ - Version \d+$/i.test(trimmed)) {
      return trimmed.replace(/ - Version (\d+)$/i, (_, n: string) => ` - Version ${parseInt(n) + 1}`);
    }
    if (/(?:^|\b)Version \d+$/i.test(trimmed)) {
      return trimmed.replace(/Version (\d+)$/i, (_, n: string) => `Version ${parseInt(n) + 1}`);
    }
    if (/Version \d+/i.test(trimmed)) {
      return trimmed.replace(/Version (\d+)/i, (_, n: string) => `Version ${parseInt(n) + 1}`);
    }
    return trimmed + ' - Version 2';
  };

  const handleSaveAndRegenerate = async () => {
    if (genLoading || savingVariant) return;
    if (!name.trim()) { showToast('Give the character a name before saving.', 'warning'); return; }
    setSavingVariant(true);
    try {
      const res = await fetch('/api/characters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          profileName: profileName || '',
          bio: bio || '',
          scenario,
          personality,
          firstMessage,
          exampleDialogue,
          groupId: selectedGroupId
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(`Could not save the character before regenerating: ${err.error || 'unknown error'}`, 'error');
        return;
      }
      mutate();
      const nextProfile = computeNextVersionProfileName(profileName);
      setProfileName(nextProfile);
      await performGeneration({ profileNameOverride: nextProfile });
    } catch (e: any) {
      showToast(`Could not save and regenerate: ${e.message || e.toString()}`, 'error');
    } finally {
      setSavingVariant(false);
    }
  };

  const performGeneration = async (opts?: { profileNameOverride?: string }) => {
    setGenError(null);
    setGenLoading(true);
    try {
      if (!name.trim() || genDescription.trim().length < 10) {
        setGenError('Enter a name and a description (≥ 10 chars) before generating.');
        setGenLoading(false);
        return;
      }
      const slidersPayload: Record<string, number> = {};
      Object.entries(sliderValues).forEach(([k, v]) => { if (!v.auto) slidersPayload[k] = v.value; });
      const resp = await fetch('/api/characters/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), profileName: (opts?.profileNameOverride ?? profileName).trim(), description: genDescription.trim(), sliders: slidersPayload, perspective: genPerspective })
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        setGenError(err.error || 'Generation failed');
      } else {
  const data = await resp.json();
  setScenario(data.scenario || '');
  setPersonality(data.personality || '');
  setFirstMessage(data.firstMessage || '');
  setExampleDialogue(data.exampleDialogue || '');
  setGenerationPhase('generated');
  // Auto-hide sliders after a successful generation
  setIsGeneratingMode(false);
      }
    } catch (e: any) {
      setGenError(e.message || 'Unexpected error');
    } finally {
      setGenLoading(false);
    }
  };
  // (Legacy modal generation logic removed below - will be replaced later by integrated mode patch)
  
  // Group management state
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupColor, setNewGroupColor] = useState('#6366f1');
  const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupColor, setEditGroupColor] = useState('');
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<number | null>(null);
  
  // Drag and drop state
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // Require 8px of movement before drag starts
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  
  useClickOutside(openMenuId !== null, () => setOpenMenuId(null));

  const toggleMenu = (characterId: number) => {
    setOpenMenuId(openMenuId === characterId ? null : characterId);
  };

  const closeMenu = () => {
    setOpenMenuId(null);
  };

  const cloneCharacter = (character: Character) => {
    // Fill the create form with character data and append " - [Clone]" to profile name
    setName(character.name);
    setProfileName(character.profileName ? `${character.profileName} - [Clone]` : `${character.name} - [Clone]`);
    setBio(character.bio || '');
    setScenario(character.scenario || '');
    setPersonality(character.personality || '');
    setFirstMessage(character.firstMessage || '');
    setExampleDialogue(character.exampleDialogue || '');
    setSelectedGroupId(character.groupId ?? null);
    setCloneSource(character);
    setCopyClonePicture(true);
    
    // Open the create form and close the menu
    setIsAdding(true);
    closeMenu();
    
    // Scroll to top to show the create form
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Group management functions
  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) {
      showToast('Enter a group name first.', 'warning');
      return;
    }

    try {
      const res = await fetch('/api/character-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newGroupName.trim(), color: newGroupColor })
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error('Failed to create group', err);
        showToast(`Could not create the group: ${err.error || 'unknown error'}`, 'error');
        return;
      }

      setIsCreatingGroup(false);
      setNewGroupName('');
      setNewGroupColor('#6366f1');
      mutateGroups();
    } catch (error) {
      console.error('Error creating group:', error);
      showToast('Could not create the group. Please try again.', 'error');
    }
  };

  const updateGroup = async (groupId: number, updates: Partial<CharacterGroup>) => {
    try {
      const res = await fetch(`/api/character-groups/${groupId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error('Failed to update group', err);
        showToast(`Could not update the group: ${err.error || 'unknown error'}`, 'error');
        return;
      }

      mutateGroups();
    } catch (error) {
      console.error('Error updating group:', error);
      showToast('Could not update the group. Please try again.', 'error');
    }
  };

  const deleteGroup = async (groupId: number) => {
    try {
      const res = await fetch(`/api/character-groups/${groupId}`, {
        method: 'DELETE'
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error('Failed to delete group', err);
        showToast(`Could not delete the group: ${err.error || 'unknown error'}`, 'error');
        return;
      }

      setConfirmDeleteGroupId(null);
      mutateGroups();
      mutate(); // Refresh characters too since they'll be ungrouped
    } catch (error) {
      console.error('Error deleting group:', error);
      showToast('Could not delete the group. Please try again.', 'error');
    }
  };

  const toggleGroupCollapse = (groupId: number) => {
    const group = groups?.find(g => g.id === groupId);
    if (group) {
      updateGroup(groupId, { isCollapsed: !group.isCollapsed });
    }
  };

  // Drag and drop handlers
  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
    setIsDragging(true);
    
    // Prevent scrolling during drag on mobile
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
  };

  // Restore body styles disabled in handleDragStart. Used by both drag end and cancel.
  const restoreBodyScroll = () => {
    document.body.style.overflow = '';
    document.body.style.touchAction = '';
  };

  const handleDragCancel = () => {
    restoreBodyScroll();
    setActiveId(null);
    setIsDragging(false);
  };

  // Build the per-list arrays (by groupId, with `null` key for ungrouped) sorted by sortOrder.
  // Returned arrays are independent copies safe to mutate.
  const buildLists = (source: Character[]): Map<number | null, Character[]> => {
    const map = new Map<number | null, Character[]>();
    for (const c of source) {
      const key: number | null = c.groupId ?? null;
      let list = map.get(key);
      if (!list) { list = []; map.set(key, list); }
      list.push(c);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    }
    return map;
  };

  // Resolve the destination groupId from a droppable / sortable id.
  // Returns null for ungrouped, otherwise the group id. Returns `undefined` if unparseable.
  const resolveTargetGroup = (overId: string): number | null | undefined => {
    if (overId === 'ungrouped') return null;
    const groupMatch = overId.match(/^group-(\d+)(?:-content)?$/);
    if (groupMatch && groupMatch[1]) return parseInt(groupMatch[1]);
    if (overId.startsWith('character-')) {
      const targetCharId = parseInt(overId.replace('character-', ''));
      const targetChar = chars?.find(c => c.id === targetCharId);
      if (!targetChar) return undefined;
      return targetChar.groupId ?? null;
    }
    return undefined;
  };

  // Shared helper used by both drag-drop and the "Move to group…" menu.
  // Sends a batch payload and optimistically updates the SWR cache so the UI doesn't snap back.
  const applyMove = async (
    characterId: number,
    destGroupId: number | null,
    destIndex?: number
  ) => {
    if (!chars) return;
    const character = chars.find(c => c.id === characterId);
    if (!character) return;
    const sourceGroupId: number | null = character.groupId ?? null;

    const lists = buildLists(chars);
    const sourceList = lists.get(sourceGroupId) ?? [];
    const destListExisting = lists.get(destGroupId) ?? [];

    const sourceIndex = sourceList.findIndex(c => c.id === characterId);
    if (sourceIndex === -1) return;

    let newSourceList = sourceList.slice();
    let newDestList: Character[];

    if (sourceGroupId === destGroupId) {
      // Same-list move: remove and reinsert.
      newSourceList.splice(sourceIndex, 1);
      const insertIdx = destIndex === undefined
        ? newSourceList.length
        : Math.max(0, Math.min(destIndex, newSourceList.length));
      newSourceList.splice(insertIdx, 0, { ...character, groupId: destGroupId });
      newDestList = newSourceList;
    } else {
      newSourceList.splice(sourceIndex, 1);
      newDestList = destListExisting.slice();
      const insertIdx = destIndex === undefined
        ? newDestList.length
        : Math.max(0, Math.min(destIndex, newDestList.length));
      newDestList.splice(insertIdx, 0, { ...character, groupId: destGroupId });
    }

    // Build the batch payload: every character whose sortOrder/groupId changed.
    const batch: { id: number; groupId: number | null; sortOrder: number }[] = [];
    newDestList.forEach((c, i) => {
      batch.push({ id: c.id, groupId: destGroupId, sortOrder: i });
    });
    if (sourceGroupId !== destGroupId) {
      newSourceList.forEach((c, i) => {
        batch.push({ id: c.id, groupId: sourceGroupId, sortOrder: i });
      });
    }

    // Apply optimistically: rebuild a flat array of characters with updated fields.
    const updatedById = new Map<number, Character>();
    newDestList.forEach((c, i) => updatedById.set(c.id, { ...c, groupId: destGroupId, sortOrder: i }));
    if (sourceGroupId !== destGroupId) {
      newSourceList.forEach((c, i) => updatedById.set(c.id, { ...c, groupId: sourceGroupId, sortOrder: i }));
    }
    const optimistic = chars.map(c => updatedById.get(c.id) ?? c);

    try {
      await mutate(
        async () => {
          const res = await fetch('/api/characters/move', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ batch })
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to move character');
          }
          return optimistic;
        },
        {
          optimisticData: optimistic,
          rollbackOnError: true,
          revalidate: true,
          populateCache: false,
        }
      );
      mutateGroups();
    } catch (error: any) {
      console.error('Error moving character:', error);
      showToast(`Could not move the character: ${error?.message || 'unknown error'}`, 'error');
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    restoreBodyScroll();

    const finishDrag = () => {
      setActiveId(null);
      setIsDragging(false);
    };

    if (!over) {
      finishDrag();
      return;
    }

    const characterId = parseInt((active.id as string).replace('character-', ''));
    const overId = over.id as string;

    // Determine destination group.
    const destGroupId = resolveTargetGroup(overId);
    if (destGroupId === undefined) {
      finishDrag();
      return;
    }

    // Determine destination index. If dropped on a character, insert at that character's slot;
    // otherwise (dropped on a group/ungrouped container), append to the end of that list.
    let destIndex: number | undefined;
    if (overId.startsWith('character-') && active.id !== over.id) {
      const lists = buildLists(chars || []);
      const destList = lists.get(destGroupId) ?? [];
      const targetCharId = parseInt(overId.replace('character-', ''));
      destIndex = destList.findIndex(c => c.id === targetCharId);
      if (destIndex === -1) destIndex = destList.length;
    }

    // No-op: same character dropped on itself.
    if (active.id === over.id) {
      finishDrag();
      return;
    }

    await applyMove(characterId, destGroupId, destIndex);
    finishDrag();
  };

  // Organize characters by groups
  const organizeCharacters = () => {
    if (!chars || !groups) return { grouped: {}, ungrouped: [] };

    const grouped: { [key: number]: Character[] } = {};
    const ungrouped: Character[] = [];

    // Initialize group arrays
    groups.forEach(group => {
      grouped[group.id] = [];
    });

    // Sort characters into groups
    chars.forEach(char => {
      if (char.groupId && grouped[char.groupId]) {
        const groupArray = grouped[char.groupId];
        if (groupArray) {
          groupArray.push(char);
        }
      } else {
        ungrouped.push(char);
      }
    });

    // Sort characters within each group by sortOrder
    Object.keys(grouped).forEach(groupId => {
      const groupArray = grouped[parseInt(groupId)];
      if (groupArray) {
        groupArray.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      }
    });

    // Sort ungrouped characters by sortOrder
    ungrouped.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

    return { grouped, ungrouped };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // client-side validation - only name is required
    if (!name.trim()) {
      showToast('Enter a character name first.', 'warning');
      return;
    }
    const clonePicture = copyClonePicture && cloneSource?.avatarUpdatedAt ? cloneSource : null;
    const res = await fetch('/api/characters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        name, 
  profileName: profileName || '', 
  bio: bio || '', 
        scenario, 
        personality, 
        firstMessage, 
        exampleDialogue, 
        groupId: selectedGroupId,
        ...(clonePicture ? { avatarFromCharacterId: clonePicture.id } : {})
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      console.error('Failed to add character', err);
      showToast(`Could not add the character: ${err.error || 'unknown error'}`, 'error');
      return;
    }
    setIsAdding(false);
    setName(''); setProfileName(''); setBio(''); setScenario(''); setPersonality(''); setFirstMessage(''); setExampleDialogue(''); setSelectedGroupId(null);
    setCloneSource(null);
    mutate();
  };

  // Handle loading state
  if (!chars || !groups) return <div className="text-center">Loading...</div>;

  // Validate data shapes (in case API returned an error object due to auth)
  const charsIsArray = Array.isArray(chars);
  const groupsIsArray = Array.isArray(groups);
  if (!charsIsArray || !groupsIsArray || error || groupsError) {
    return (
      <div className="text-center text-error">
        <p>Failed to load characters or groups.</p>
        {!charsIsArray && <p>Characters response was not a list (maybe not authenticated).</p>}
        {!groupsIsArray && <p>Groups response was not a list (maybe not authenticated).</p>}
        <button className="btn btn-secondary mt-4" onClick={() => { location.reload(); }}>Retry</button>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>Characters - AI Character Builder</title>
        <meta name="description" content="Create and manage AI characters with detailed personalities, scenarios, and backstories for immersive conversations." />
      </Head>

      <PageHeader title="Characters" />

      <div className="card mb-6">
        <SeasonalCap />
        <div className="card-header">
          <h3 className="card-title">Create New Character</h3>
          <p className="card-description">Design detailed AI characters with personalities and backgrounds</p>
        </div>
        
        {isAdding ? (
          <form onSubmit={handleSubmit}>
            {isGeneratingMode && (
              <div className="md:col-span-2 generation-panel">
                <div className="generation-panel-inner">
                  <div className="generation-panel-header">
                    <span className="generation-badge">AI GENERATION SETUP</span>
                  </div>
                  <p className="generation-help">Provide a concept description, choose perspective, and tune sliders. {generationPhase === 'input' ? 'Content fields appear after generation.' : 'Adjust parameters and regenerate to overwrite the generated sections.'}</p>
                  <div className="generation-perspective">
                    <label className={`perspective-option ${genPerspective === 'first' ? 'active' : ''}`}>
                      <input type="radio" name="perspective" value="first" checked={genPerspective === 'first'} onChange={() => setGenPerspective('first')} />
                      <span>First Person</span>
                    </label>
                    <label className={`perspective-option ${genPerspective === 'third' ? 'active' : ''}`}>
                      <input type="radio" name="perspective" value="third" checked={genPerspective === 'third'} onChange={() => setGenPerspective('third')} />
                      <span>Third Person</span>
                    </label>
                    <label className="perspective-option" style={{marginLeft:'auto'}}>
                      <input type="checkbox" checked={showAdvanced} onChange={(e)=>setShowAdvanced(e.target.checked)} />
                      <span>Show Advanced</span>
                    </label>
                  </div>
                </div>
                {/* styles moved to globals.css */}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cloneSource?.avatarUpdatedAt && (
                <div className="form-group">
                  <span className="form-label">Picture</span>
                  <label className="clone-picture-option">
                    <input
                      type="checkbox"
                      className="form-checkbox"
                      checked={copyClonePicture}
                      onChange={e => setCopyClonePicture(e.target.checked)}
                    />
                    <Avatar name={cloneSource.name} src={characterAvatarUrl(cloneSource, null)} size="2.5rem" />
                    <span className="text-sm">Copy the picture from {cloneSource.profileName || cloneSource.name}</span>
                  </label>
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Character Name</label>
                <input 
                  className="form-input"
                  value={name} 
                  onChange={e => setName(e.target.value)}
                  placeholder="Enter character name (used in chats)"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Profile Name (Optional)</label>
                <input 
                  className="form-input"
                  value={profileName} 
                  onChange={e => setProfileName(e.target.value)}
                  placeholder="Display name for menus and selection (optional)"
                />
                <small className="text-xs text-muted mt-1">If provided, this will be shown in dropdowns instead of the name</small>
              </div>
              {(!isGeneratingMode || generationPhase === 'generated') && (
                <div className="form-group">
                  <label className="form-label">Bio (Optional)</label>
                  <textarea 
                    className="form-textarea"
                    value={bio} 
                    onChange={e => setBio(e.target.value)}
                    placeholder="Brief description to help identify this character..."
                    rows={2}
                  />
                  <small className="text-xs text-muted mt-1">Personal notes about this character - not sent to AI</small>
                </div>
              )}
              {isGeneratingMode && generationPhase === 'input' && (
                <div className="form-group md:col-span-2">
                  <label className="form-label flex items-center gap-2">
                    Generation Description
                    <span className="text-xs font-normal text-muted">(Used by AI to fill the sections below)</span>
                  </label>
                  <textarea
                    className="form-textarea"
                    value={genDescription}
                    onChange={e => setGenDescription(e.target.value)}
                    placeholder="Describe concept, themes, mood, motivations, relationships, era, genre..."
                    rows={3}
                  />
                  <small className="text-xs text-muted mt-1">Minimum 10 chars. Unchecked sliders = fixed value; checked Auto lets AI choose.</small>
                </div>
              )}
              {(!isGeneratingMode || generationPhase === 'generated') && (
                <div className="form-group">
                  <label className="form-label">Group (Optional)</label>
                  <select 
                    className="form-input"
                    value={selectedGroupId || ''}
                    onChange={e => setSelectedGroupId(e.target.value ? parseInt(e.target.value) : null)}
                  >
                    <option value="">No Group</option>
                    {groups?.map(group => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                  <small className="text-xs text-muted mt-1">Assign this character to a group for better organization</small>
                </div>
              )}
              {(!isGeneratingMode || generationPhase === 'generated') && (
                <>
                  <div className="form-group">
                    <label className="form-label">Scenario</label>
                    <textarea 
                      className="form-textarea"
                      value={scenario} 
                      onChange={e => setScenario(e.target.value)}
                      placeholder="Describe the setting and context..."
                      rows={3}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Personality</label>
                    <textarea 
                      className="form-textarea"
                      value={personality} 
                      onChange={e => setPersonality(e.target.value)}
                      placeholder="Describe personality traits, quirks, and behavior..."
                      rows={3}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">First Message</label>
                    <textarea 
                      className="form-textarea"
                      value={firstMessage} 
                      onChange={e => setFirstMessage(e.target.value)}
                      placeholder="The character's opening message..."
                      rows={3}
                    />
                  </div>
                </>
              )}
            </div>
            {(!isGeneratingMode || generationPhase === 'generated') && (
              <div className="form-group">
                <label className="form-label">Example Dialogue</label>
                <textarea 
                  className="form-textarea"
                  value={exampleDialogue} 
                  onChange={e => setExampleDialogue(e.target.value)}
                  placeholder="Sample conversation showing the character's speaking style..."
                  rows={4}
                />
              </div>
            )}
            {isGeneratingMode && generationPhase === 'generated' && (
              <div className="form-group">
                <label className="form-label flex items-center gap-2">
                  Generation Description
                  <span className="text-xs font-normal text-muted">(Modify and Regenerate to overwrite generated fields)</span>
                </label>
                <textarea
                  className="form-textarea"
                  value={genDescription}
                  onChange={e => setGenDescription(e.target.value)}
                  placeholder="Refine or change concept, themes, mood, motivations, relationships, era, genre..."
                  rows={3}
                />
                <small className="text-xs text-muted mt-1">Regenerate overwrites Scenario, Personality, First Message, Example Dialogue. Minimum 10 chars.</small>
              </div>
            )}
            {isGeneratingMode && (
              <div className="generation-sliders">
                <div className="generation-sliders-header">
                  <h4 className="text-lg font-semibold mb-1">Tuning Sliders</h4>
                  <p className="hint">Adjust values; Auto lets AI decide. {generationPhase === 'input' ? 'Generate populates content.' : 'Regenerate overwrites content.'}</p>
                </div>
                <div className="space-y-6">
                  {['Personality','Scenario','Writing','Initial'].map(cat => (
                    <div key={cat} className="category-block">
                      <h5 className="slider-category">{cat === 'Writing' ? 'Writing Style' : cat === 'Initial' ? 'Initial Message' : cat}</h5>
                      <div className="slider-grid">
                        {sliderConfigs.filter(s => s.category === cat && (showAdvanced || !s.advanced)).map(cfg => {
                          const sv = sliderValues[cfg.key] || { value: 50, auto: false };
                          return (
                            <div key={cfg.key} className="slider-card">
                              <div className="flex items-center justify-between mb-1">
                                <label className="font-medium text-xs tracking-wide">{cfg.label}</label>
                                <div className="flex items-center gap-2 text-[10px]">
                                  <label className="flex items-center gap-1 cursor-pointer select-none">
                                    <input type="checkbox" checked={sv.auto} onChange={(e) => setSliderValues(v => ({ ...v, [cfg.key]: { value: sv.value, auto: e.target.checked } }))} /> Auto
                                  </label>
                                  {devMode && !sv.auto && <span className="font-mono text-xs">{sv.value}</span>}
                                </div>
                              </div>
                              <div className="slider-help">{cfg.help}</div>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                value={sv.value}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value);
                                  setSliderValues(v => ({ ...v, [cfg.key]: { value: isNaN(val) ? sv.value : val, auto: false } }));
                                }}
                                className={`form-range ${sv.auto ? 'range-auto' : 'range-active'}`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                {genError && <div className="text-error text-sm mt-4">{genError}</div>}
                <div className="generation-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => performGeneration()}
                    disabled={genLoading}
                    aria-busy={genLoading ? 'true' : 'false'}
                  >
                    {genLoading ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span>Generating…</span>
                        <span className="loading-spinner" aria-hidden="true" />
                      </span>
                    ) : generationPhase === 'generated' ? 'Regenerate' : 'Generate'}
                  </button>
                  {generationPhase === 'generated' && !genLoading && (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={handleSaveAndRegenerate}
                        disabled={savingVariant}
                        title="Save current character (new record) then regenerate with incremented Version suffix"
                      >
                        {savingVariant ? 'Saving…' : 'Save & Regenerate'}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => setIsGeneratingMode(false)}>Hide Generation Tools</button>
                    </>
                  )}
                </div>
                {/* styles moved to globals.css */}
              </div>
            )}
            {!isGeneratingMode && generationPhase === 'generated' && (
              <div className="mb-4">
                <button type="button" className="btn btn-secondary" onClick={() => setIsGeneratingMode(true)}>Adjust Generation</button>
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-3">
              {(!isGeneratingMode || generationPhase === 'generated') && (
                <button type="submit" className="btn btn-primary">Save Character</button>
              )}
              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={() => {
                  setIsAdding(false);
                  setName(''); setProfileName(''); setBio(''); setScenario(''); setPersonality(''); setFirstMessage(''); setExampleDialogue(''); setSelectedGroupId(null); resetGenerationMode();
                  setCloneSource(null);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="button-container">
            <button className="btn btn-primary" onClick={() => setIsAdding(true)}>
              + New Character
            </button>
            <button className="btn btn-secondary" onClick={() => { setIsAdding(true); setIsGeneratingMode(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
              ✨ Generate Character
            </button>
            {/* styles moved to globals.css */}
          </div>
        )}
      </div>

      {/* Search Characters */}
      <div className="card mb-6">
        <div className="card-header">
          <h3 className="card-title">Search Characters</h3>
          <p className="card-description">Filter by name, display name, bio, scenario, personality, first message, or example dialogue</p>
        </div>
        <div className="form-group mb-0">
          <input
            className="form-input"
            type="text"
            placeholder="Type to search characters..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {devMode && chars.length > 0 && (
        <div className="select-bar">
          <div className="select-toolbar">
            {selectMode ? (
              <>
                <span className="select-toolbar__count">{selectedIds.size} selected</span>
                <button className="btn btn-secondary btn-small" onClick={() => toggleSelectAllFor(chars)}>
                  {chars.every(c => selectedIds.has(c.id)) ? 'Deselect all' : 'Select all'}
                </button>
                <button
                  className={`btn btn-danger btn-small ${selectedIds.size === 0 ? 'btn-disabled-muted' : ''}`}
                  onClick={() => setShowBulkDeleteModal(true)}
                  disabled={selectedIds.size === 0}
                >
                  Delete Selected
                </button>
                <button className="btn btn-secondary btn-small" onClick={exitSelectMode}>
                  Cancel
                </button>
              </>
            ) : (
              <button className="btn btn-secondary btn-small" onClick={enterSelectMode}>
                Select
              </button>
            )}
          </div>
        </div>
      )}

      {/* Character Groups and Drag-Drop Context */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        {(() => {
          const query = searchQuery.trim().toLowerCase();
          const isSearching = query.length > 0;
          const matches = (c: Character) => {
            const fields = [
              c.name,
              c.profileName || '',
              c.bio || '',
              c.scenario || '',
              c.personality || '',
              c.firstMessage || '',
              c.exampleDialogue || ''
            ];
            return fields.some(v => v.toLowerCase().includes(query));
          };

          if (isSearching) {
            const filtered = chars.filter(matches);
            return (
              <div className="card mb-6 character-group-card">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xl font-semibold text-primary mb-0">Search Results</h3>
                    <span className="text-sm text-muted">({filtered.length} {filtered.length === 1 ? 'character' : 'characters'})</span>
                  </div>
                  <span className="text-xs text-muted">Groups are hidden while searching</span>
                </div>
                {filtered.length === 0 ? (
                  <div className="text-center py-8 text-muted">No characters match your search.</div>
                ) : (
                  <SortableContext items={filtered.map(c => `character-${c.id}`)} strategy={rectSortingStrategy}>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {filtered.map((character) => (
                        <SortableCharacterCard
                          key={character.id}
                          character={character}
                          expandedId={expandedId}
                          setExpandedId={setExpandedId}
                          editingId={editingId}
                          setEditingId={setEditingId}
                          editName={editName}
                          setEditName={setEditName}
                          editProfileName={editProfileName}
                          setEditProfileName={setEditProfileName}
                          editBio={editBio}
                          setEditBio={setEditBio}
                          editScenario={editScenario}
                          setEditScenario={setEditScenario}
                          editPersonality={editPersonality}
                          setEditPersonality={setEditPersonality}
                          editFirstMessage={editFirstMessage}
                          setEditFirstMessage={setEditFirstMessage}
                          editExampleDialogue={editExampleDialogue}
                          setEditExampleDialogue={setEditExampleDialogue}
                          editGroupId={editGroupId}
                          setEditGroupId={setEditGroupId}
                          groups={groups}
                          openMenuId={openMenuId}
                          setOpenMenuId={setOpenMenuId}
                          confirmDeleteId={confirmDeleteId}
                          setConfirmDeleteId={setConfirmDeleteId}
                          onClone={cloneCharacter}
                          onDelete={async (id: number) => {
                            await fetch(`/api/characters/${id}`, { method: 'DELETE' });
                            setConfirmDeleteId(null);
                            mutate();
                            closeMenu();
                          }}
                          onMove={applyMove}
                          mutate={mutate}
                          closeMenu={closeMenu}
                          disableDrag={true}
                          selectMode={selectMode}
                          isSelected={selectedIds.has(character.id)}
                          onToggleSelect={toggleSelected}
                          onEditPicture={editCharacterPicture}
                        />
                      ))}
                    </div>
                  </SortableContext>
                )}
              </div>
            );
          }

          return null;
        })()}

        {/* Character Groups */}
  {searchQuery.trim().length === 0 && groupsIsArray && groups.map(group => {
          const { grouped } = organizeCharacters();
          const groupCharacters = grouped[group.id] || [];
          
          return (
            <DroppableArea
              key={group.id}
              id={`group-${group.id}`}
              className="mb-6"
            >
              <div 
                key={group.id} 
                className={`card character-group-card cursor-pointer select-none transition-colors duration-150 hover:bg-gray-100 hover:bg-opacity-10 ${
                  isDragging ? 'border-2 border-dashed border-transparent hover:border-blue-400 hover:bg-blue-50 hover:bg-opacity-20' : ''
                }`} 
                style={{ borderLeft: `4px solid ${group.color}` }}
                onClick={() => toggleGroupCollapse(group.id)}
                title={group.isCollapsed ? 'Click to expand group or drop characters here' : 'Click to collapse group'}
              >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    {groupAvatarUrl(group) ? (
                      <Avatar name={group.name} src={groupAvatarUrl(group)} size="2.25rem" />
                    ) : (
                      <div 
                        style={{ 
                          width: '12px', 
                          height: '12px', 
                          backgroundColor: group.color, 
                          borderRadius: '2px' 
                        }}
                      ></div>
                    )}
                    <h3 className="text-xl font-semibold text-primary mb-0">{group.name}</h3>
                    <span className="text-sm text-muted">({groupCharacters.length} characters)</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  {selectMode && groupCharacters.length > 0 && (
                    <button
                      className="btn btn-secondary btn-small"
                      onClick={e => {
                        e.stopPropagation();
                        toggleSelectAllFor(groupCharacters);
                      }}
                    >
                      {groupCharacters.every(c => selectedIds.has(c.id)) ? 'Deselect all' : 'Select all'}
                    </button>
                  )}
                  {editingGroupId === group.id ? (
                    <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <input 
                        type="text"
                        className="form-input"
                        value={editGroupName}
                        onChange={e => setEditGroupName(e.target.value)}
                        style={{ width: '150px' }}
                        placeholder="Group name"
                      />
                      <input 
                        type="color"
                        className="form-input"
                        value={editGroupColor}
                        onChange={e => setEditGroupColor(e.target.value)}
                        style={{ width: '40px', height: '32px', padding: '2px' }}
                      />
                      <button
                        className="btn btn-primary btn-small"
                        onClick={() => {
                          updateGroup(group.id, { name: editGroupName, color: editGroupColor });
                          setEditingGroupId(null);
                          setEditGroupName('');
                          setEditGroupColor('');
                        }}
                      >
                        ✓
                      </button>
                      <button
                        className="btn btn-secondary btn-small"
                        onClick={() => {
                          setEditingGroupId(null);
                          setEditGroupName('');
                          setEditGroupColor('');
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <DropdownMenu
                      entityId={`group-${group.id}`}
                      isOpen={openMenuId === `group-${group.id}`}
                      onToggle={() => setOpenMenuId(`group-${group.id}`)}
                      onClose={() => setOpenMenuId(null)}
                      stopPropagation
                    >
                      <DropdownMenuItem
                        icon="✏️"
                        label="Edit Group"
                        onClick={() => {
                          setEditingGroupId(group.id);
                          setEditGroupName(group.name);
                          setEditGroupColor(group.color);
                          setOpenMenuId(null);
                        }}
                      />
                      <DropdownMenuItem
                        icon="🖼️"
                        label={group.avatarUpdatedAt ? 'Change Picture' : 'Add Picture'}
                        onClick={() => {
                          setPictureTarget({ kind: 'group', group });
                          setOpenMenuId(null);
                        }}
                      />
                      <DropdownMenuDivider />
                      <ConfirmDeleteItem
                        label="Delete Group"
                        isConfirming={confirmDeleteGroupId === group.id}
                        onRequestDelete={() => setConfirmDeleteGroupId(group.id)}
                        onConfirm={() => deleteGroup(group.id)}
                        onCancel={() => {
                          setConfirmDeleteGroupId(null);
                          setOpenMenuId(null);
                        }}
                      />
                    </DropdownMenu>
                  )}
                </div>
              </div>
              
              {!group.isCollapsed && (
                <div onClick={(e) => e.stopPropagation()}>
                  <DroppableArea
                    id={`group-${group.id}-content`}
                    className="min-h-24 rounded-lg p-4 border-2 border-dashed character-group-dropzone"
                    style={{
                      backgroundColor: 'var(--bg-tertiary)',
                      borderColor: 'var(--border-secondary)'
                    }}
                  >
                  {groupCharacters.length === 0 ? (
                    <div className="text-center py-8 text-muted">
                      <p>No characters in this group yet.</p>
                      <p className="text-sm">Drag characters here to add them to this group.</p>
                    </div>
                  ) : (
                    <SortableContext items={groupCharacters.map(c => `character-${c.id}`)} strategy={rectSortingStrategy}>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {groupCharacters.map((character) => (
                          <SortableCharacterCard
                            key={character.id}
                            character={character}
                            expandedId={expandedId}
                            setExpandedId={setExpandedId}
                            editingId={editingId}
                            setEditingId={setEditingId}
                            editName={editName}
                            setEditName={setEditName}
                            editProfileName={editProfileName}
                            setEditProfileName={setEditProfileName}
                            editBio={editBio}
                            setEditBio={setEditBio}
                            editScenario={editScenario}
                            setEditScenario={setEditScenario}
                            editPersonality={editPersonality}
                            setEditPersonality={setEditPersonality}
                            editFirstMessage={editFirstMessage}
                            setEditFirstMessage={setEditFirstMessage}
                            editExampleDialogue={editExampleDialogue}
                            setEditExampleDialogue={setEditExampleDialogue}
                            editGroupId={editGroupId}
                            setEditGroupId={setEditGroupId}
                            groups={groups}
                            openMenuId={openMenuId}
                            setOpenMenuId={setOpenMenuId}
                            confirmDeleteId={confirmDeleteId}
                            setConfirmDeleteId={setConfirmDeleteId}
                            onClone={cloneCharacter}
                            onDelete={async (id: number) => {
                              await fetch(`/api/characters/${id}`, { method: 'DELETE' });
                              setConfirmDeleteId(null);
                              mutate();
                              closeMenu();
                            }}
                            onMove={applyMove}
                            mutate={mutate}
                            closeMenu={closeMenu}
                            selectMode={selectMode}
                            isSelected={selectedIds.has(character.id)}
                            onToggleSelect={toggleSelected}
                            onEditPicture={editCharacterPicture}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  )}
                </DroppableArea>
              </div>
              )}
              </div>
            </DroppableArea>
          );
        })}

  {/* Ungrouped Characters */}
  {searchQuery.trim().length === 0 && (() => {
          const { ungrouped } = organizeCharacters();
          
          return (
            <div className="card mb-6 character-group-card">
              <div className="mb-4">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xl font-semibold text-primary mb-0">Ungrouped Characters</h3>
                    <span className="text-sm text-muted">({ungrouped.length} characters)</span>
                  </div>
                  {selectMode && ungrouped.length > 0 && (
                    <button
                      className="btn btn-secondary btn-small"
                      onClick={() => toggleSelectAllFor(ungrouped)}
                    >
                      {ungrouped.every(c => selectedIds.has(c.id)) ? 'Deselect all' : 'Select all'}
                    </button>
                  )}
                </div>
                
                {/* New group button - responsive */}
                {!isCreatingGroup && (
                  <div className="mb-3">
                    <button 
                      className="btn btn-primary btn-small new-group-btn" 
                      onClick={() => setIsCreatingGroup(true)}
                      title="Create new character group"
                    >
                      + New Group
                    </button>
                    <style jsx>{`
                      .new-group-btn {
                        width: 100%;
                      }
                      @media (min-width: 640px) {
                        .new-group-btn {
                          width: auto;
                        }
                      }
                    `}</style>
                  </div>
                )}
                
                {/* Group creation form - responsive layout */}
                {isCreatingGroup && (
                  <div className="border rounded-lg p-4 mb-4" style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border-primary)' }}>
                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                      <div className="flex-1 w-full sm:w-auto">
                        <input 
                          type="text"
                          className="form-input"
                          value={newGroupName} 
                          onChange={e => setNewGroupName(e.target.value)}
                          placeholder="Group name"
                          style={{ width: '100%', minWidth: '200px' }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              createGroup(e as any);
                            }
                          }}
                        />
                      </div>
                      <div>
                        <input 
                          type="color"
                          className="form-input"
                          value={newGroupColor}
                          onChange={e => setNewGroupColor(e.target.value)}
                          style={{ width: '50px', height: '40px', padding: '4px' }}
                        />
                      </div>
                      <div className="flex gap-2 w-full sm:w-auto">
                        <button
                          className="btn btn-primary"
                          style={{ padding: '8px 16px', fontSize: '14px' }}
                          onClick={(e) => createGroup(e as any)}
                        >
                          Create
                        </button>
                        <button
                          className="btn btn-secondary"
                          style={{ padding: '8px 16px', fontSize: '14px' }}
                          onClick={() => {
                            setIsCreatingGroup(false);
                            setNewGroupName('');
                            setNewGroupColor('#6366f1');
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              
              <DroppableArea
                id="ungrouped"
                className="min-h-24 rounded-lg p-4 border-2 border-dashed character-group-dropzone"
                style={{
                  backgroundColor: 'var(--bg-tertiary)',
                  borderColor: 'var(--border-secondary)'
                }}
              >
                <div onClick={(e) => e.stopPropagation()}>
                {ungrouped.length === 0 ? (
                  <div className="text-center py-8 text-muted">
                    <p>No ungrouped characters.</p>
                    <p className="text-sm">Create character groups above, then drag characters here to ungroup them.</p>
                  </div>
                ) : (
                  <SortableContext items={ungrouped.map(c => `character-${c.id}`)} strategy={rectSortingStrategy}>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {ungrouped.map((character) => (
                        <SortableCharacterCard
                          key={character.id}
                          character={character}
                          expandedId={expandedId}
                          setExpandedId={setExpandedId}
                          editingId={editingId}
                          setEditingId={setEditingId}
                          editName={editName}
                          setEditName={setEditName}
                          editProfileName={editProfileName}
                          setEditProfileName={setEditProfileName}
                          editBio={editBio}
                          setEditBio={setEditBio}
                          editScenario={editScenario}
                          setEditScenario={setEditScenario}
                          editPersonality={editPersonality}
                          setEditPersonality={setEditPersonality}
                          editFirstMessage={editFirstMessage}
                          setEditFirstMessage={setEditFirstMessage}
                          editExampleDialogue={editExampleDialogue}
                          setEditExampleDialogue={setEditExampleDialogue}
                          editGroupId={editGroupId}
                          setEditGroupId={setEditGroupId}
                          groups={groups}
                          openMenuId={openMenuId}
                          setOpenMenuId={setOpenMenuId}
                          confirmDeleteId={confirmDeleteId}
                          setConfirmDeleteId={setConfirmDeleteId}
                          onClone={cloneCharacter}
                          onDelete={async (id: number) => {
                            await fetch(`/api/characters/${id}`, { method: 'DELETE' });
                            setConfirmDeleteId(null);
                            mutate();
                            closeMenu();
                          }}
                          onMove={applyMove}
                          mutate={mutate}
                          closeMenu={closeMenu}
                          selectMode={selectMode}
                          isSelected={selectedIds.has(character.id)}
                          onToggleSelect={toggleSelected}
                          onEditPicture={editCharacterPicture}
                        />
                      ))}
                    </div>
                  </SortableContext>
                )}
                </div>
              </DroppableArea>
            </div>
          );
        })()}

        {searchQuery.trim().length === 0 && (
          <DragOverlay dropAnimation={{
            duration: 0,
            easing: 'ease'
          }}>
            {activeId ? (
              <div className="card opacity-80 transform rotate-2">
                <div className="text-lg font-semibold text-primary">
                  {chars?.find(c => `character-${c.id}` === activeId)?.name || 'Character'}
                </div>
              </div>
            ) : null}
          </DragOverlay>
        )}
      </DndContext>

      {chars.length === 0 && (
        <div className="text-center py-12">
          <p className="text-secondary mb-4">No characters created yet.</p>
          <button className="btn btn-primary" onClick={() => setIsAdding(true)}>
            Create Your First Character
          </button>
        </div>
      )}

      {showBulkDeleteModal && (
        <Modal
          open
          onClose={() => setShowBulkDeleteModal(false)}
          title="🗑️ Delete Characters"
          maxWidth="500px"
          footer={
            <div className="flex gap-3 justify-center">
              <button
                className="btn btn-secondary"
                onClick={() => setShowBulkDeleteModal(false)}
                disabled={bulkDeleting}
              >
                Cancel
              </button>
              <button
                className={`btn btn-danger ${bulkDeleting ? 'btn-disabled-muted' : ''}`}
                onClick={bulkDeleteSelected}
                disabled={bulkDeleting}
              >
                {bulkDeleting ? 'Deleting...' : `Delete ${selectedIds.size} Character${selectedIds.size !== 1 ? 's' : ''}`}
              </button>
            </div>
          }
        >
          <div className="text-center">
            <p className="mb-4">
              Delete {selectedIds.size} character{selectedIds.size !== 1 ? 's' : ''}? Every chat belonging to them will be removed too.
            </p>
            <div className="text-sm text-muted mb-4">
              <strong>⚠️ This action cannot be undone.</strong>
            </div>
          </div>
        </Modal>
      )}

      {pictureTarget?.kind === 'character' && (
        <AvatarEditor
          title={`Picture for ${pictureTarget.character.name}`}
          name={pictureTarget.character.name}
          currentSrc={characterAvatarUrl(pictureTarget.character, null)}
          fallbackSrc={groupAvatarUrl(pictureTarget.character.group)}
          fallbackNote={`Showing the ${pictureTarget.character.group?.name ?? 'group'} group's picture until this character has its own.`}
          endpoint={`/api/characters/${pictureTarget.character.id}/avatar`}
          autoGenerateCharacterId={pictureTarget.character.personality?.trim() ? pictureTarget.character.id : undefined}
          onClose={() => setPictureTarget(null)}
          onSaved={() => { mutate(); }}
        />
      )}

      {pictureTarget?.kind === 'group' && (
        <AvatarEditor
          title={`Picture for ${pictureTarget.group.name}`}
          name={pictureTarget.group.name}
          currentSrc={groupAvatarUrl(pictureTarget.group)}
          description="Characters in this group that don't have their own picture show this one."
          endpoint={`/api/character-groups/${pictureTarget.group.id}/avatar`}
          onClose={() => setPictureTarget(null)}
          onSaved={() => { mutateGroups(); mutate(); }}
        />
      )}

    </>
  );
}
