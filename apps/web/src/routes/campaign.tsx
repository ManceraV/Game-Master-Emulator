import { label } from '@gme/content';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PreparedFields } from '../components/prepared-fields.tsx';
import { RuleSettingsEditor } from '../components/rule-settings-editor.tsx';
import { useToast } from '../components/toast.tsx';
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  PageTitle,
  Spinner,
  Tabs,
  TextArea,
  TextField,
} from '../components/ui.tsx';
import { useLocale } from '../i18n/index.ts';
import { AlbumTab } from '../illustrations/album.tsx';
import { api, type Body as ApiBody, isFinalError } from '../lib/api.ts';
import { useLiveCampaign } from '../lib/live.ts';
import { adventuresQuery, campaignQuery, elementsQuery, keys } from '../lib/queries.ts';
import type {
  Campaign,
  CampaignElement,
  ElementKind,
  PlayerCharacter,
  RuleSettings,
} from '../lib/types.ts';
import { DeleteCampaignDialog } from '../campaign/campaign-actions.tsx';
import { GmWebCard } from '../campaign/gm-web-card.tsx';
import { PortraitButton } from '../portraits/portrait.tsx';
import { MembersPanel } from '../campaign/members-panel.tsx';
import { QueryError } from './query-error.tsx';

const route = getRouteApi('/authed/shell/campaigns/$campaignId');

type Tab = 'adventures' | 'characters' | 'elements' | 'album' | 'rules' | 'members';

function AdventuresTab({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const adventures = useQuery(adventuresQuery(campaign.id));
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [carryOver, setCarryOver] = useState(true);
  const [prepared, setPrepared] = useState(campaign.ruleSettings.preparedAdventure);

  const create = useMutation({
    mutationFn: () =>
      api('createAdventure', {
        params: { campaignId: campaign.id },
        body: {
          carryOver,
          preparedAdventure: prepared,
          ...(title.trim() ? { title: title.trim() } : {}),
        },
      }),
    onSuccess: async (state) => {
      queryClient.setQueryData(keys.adventure(state.adventure.id), state);
      void queryClient.invalidateQueries({ queryKey: keys.adventures(campaign.id) });
      void queryClient.invalidateQueries({ queryKey: keys.campaigns });
      await navigate({
        to: '/adventures/$adventureId',
        params: { adventureId: state.adventure.id },
      });
    },
    onError: toast.fail,
  });

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    create.mutate();
  };

  if (adventures.isPending) return <Spinner label={t('app.loading')} />;
  if (!adventures.data || isFinalError(adventures.error))
    return <QueryError error={adventures.error} />;
  const list = adventures.data.adventures;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          onClick={() => {
            setOpen(true);
          }}
        >
          {t('campaign.newAdventure')}
        </Button>
        {/* Las aventuras pre-hechas (D35) se empiezan desde la biblioteca, en esta campaña o en otra. */}
        <Link
          to="/library"
          className="rounded-lg border border-line bg-raised px-3.5 py-2 text-sm font-medium hover:border-accent"
        >
          {t('library.fromCampaign')}
        </Link>
      </div>
      {list.length === 0 ? (
        <EmptyState title={t('campaign.noAdventures')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {[...list].reverse().map((adventure) => (
            <li key={adventure.id} className="gme-card flex flex-wrap items-center gap-4 px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted">
                  {t('campaign.adventureNumber', { number: adventure.number })}
                </p>
                <p className="font-display text-lg font-semibold">{adventure.title}</p>
                <p className="text-xs text-muted">
                  {t('campaign.scenes', { count: adventure.sceneCount })} ·{' '}
                  {t('campaign.chaos', { value: adventure.chaosFactor })}
                </p>
              </div>
              <Badge>{t(`campaign.status.${adventure.status}`)}</Badge>
              {adventure.sceneCount > 0 ? (
                <Link
                  to="/adventures/$adventureId/chronicle"
                  params={{ adventureId: adventure.id }}
                  aria-label={t('chronicle.openOf', { title: adventure.title })}
                  className="rounded-lg border border-line bg-raised px-3.5 py-2 text-sm hover:border-accent"
                >
                  {t('chronicle.title')}
                </Link>
              ) : null}
              <Link
                to="/adventures/$adventureId"
                params={{ adventureId: adventure.id }}
                className="rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-accent-ink hover:brightness-110"
              >
                {t('campaign.play')}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <GmWebCard campaign={campaign} />
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={t('campaign.newAdventure')}
      >
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <TextField
            data-autofocus
            label={t('campaign.adventureTitle')}
            value={title}
            maxLength={120}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
          />
          {list.length > 0 ? (
            <Checkbox
              label={t('campaign.carryOver')}
              checked={carryOver}
              onChange={(e) => {
                setCarryOver(e.target.checked);
              }}
            />
          ) : null}
          <PreparedFields value={prepared} onChange={setPrepared} />
          <Button type="submit" variant="primary" disabled={create.isPending} className="self-end">
            {t('app.create')}
          </Button>
        </form>
      </Dialog>
    </div>
  );
}

function CharacterRow({ character }: { character: PlayerCharacter }) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(character);
  const dirty =
    draft.name !== character.name ||
    draft.concept !== character.concept ||
    draft.notes !== character.notes;
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: keys.campaign(character.campaignId) });

  const save = useMutation({
    mutationFn: () =>
      api('updateCharacter', {
        params: { characterId: character.id },
        body: { name: draft.name.trim(), concept: draft.concept, notes: draft.notes },
      }),
    onSuccess: refresh,
    onError: toast.fail,
  });
  const remove = useMutation({
    mutationFn: () => api('deleteCharacter', { params: { characterId: character.id } }),
    onSuccess: refresh,
    onError: toast.fail,
  });

  return (
    <li className="gme-card grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 px-5 py-4 sm:grid-cols-[auto_1fr_1fr]">
      <div className="self-center sm:row-span-3 sm:self-start sm:pt-1">
        <PortraitButton
          campaignId={character.campaignId}
          character={{ id: character.id, name: character.name, hint: character.concept }}
          size="lg"
        />
      </div>
      <TextField
        label={t('campaign.pcs.name')}
        value={draft.name}
        maxLength={100}
        onChange={(e) => {
          setDraft({ ...draft, name: e.target.value });
        }}
      />
      <TextField
        className="col-span-2 sm:col-span-1"
        label={t('campaign.pcs.concept')}
        value={draft.concept}
        maxLength={300}
        onChange={(e) => {
          setDraft({ ...draft, concept: e.target.value });
        }}
      />
      <TextArea
        className="col-span-2"
        label={t('campaign.pcs.notes')}
        value={draft.notes}
        maxLength={5000}
        onChange={(e) => {
          setDraft({ ...draft, notes: e.target.value });
        }}
      />
      <div className="col-span-2 flex gap-2 sm:col-start-2">
        <Button
          variant="primary"
          size="sm"
          disabled={!dirty || !draft.name.trim() || save.isPending}
          onClick={() => {
            save.mutate();
          }}
        >
          {t('app.save')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={remove.isPending}
          onClick={() => {
            remove.mutate();
          }}
        >
          {t('app.delete')}
        </Button>
      </div>
    </li>
  );
}

/** En The One Ring los personajes son héroes con hoja: se llevan en la Compañía. */
function TorHeroesNotice({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  return (
    <div className="gme-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <p className="text-sm">{t('tor.system.heroesInCompany')}</p>
      <Link
        to="/campaigns/$campaignId/company"
        params={{ campaignId }}
        className="inline-flex items-center rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-accent-ink hover:brightness-110"
      >
        {t('tor.company.manage')}
      </Link>
    </div>
  );
}

function CharactersTab({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [concept, setConcept] = useState('');

  const create = useMutation({
    mutationFn: () =>
      api('createCharacter', {
        params: { campaignId: campaign.id },
        body: { name: name.trim(), concept: concept.trim() },
      }),
    onSuccess: async () => {
      setName('');
      setConcept('');
      await queryClient.invalidateQueries({ queryKey: keys.campaign(campaign.id) });
    },
    onError: toast.fail,
  });

  return (
    <div className="flex flex-col gap-4">
      {campaign.characters.length === 0 ? (
        <p className="text-sm text-muted">{t('campaign.pcs.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {campaign.characters.map((c) => (
            <CharacterRow key={c.id} character={c} />
          ))}
        </ul>
      )}
      <form
        className="gme-card flex flex-wrap items-end gap-3 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create.mutate();
        }}
      >
        <TextField
          className="min-w-40 flex-1"
          label={t('campaign.pcs.name')}
          value={name}
          maxLength={100}
          onChange={(e) => {
            setName(e.target.value);
          }}
        />
        <TextField
          className="min-w-52 flex-[2]"
          label={t('campaign.pcs.concept')}
          value={concept}
          maxLength={300}
          onChange={(e) => {
            setConcept(e.target.value);
          }}
        />
        <Button type="submit" variant="primary" disabled={!name.trim() || create.isPending}>
          {t('campaign.pcs.add')}
        </Button>
      </form>
    </div>
  );
}

function ElementItem({ element }: { element: CampaignElement }) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [name, setName] = useState(element.name);
  const update = useMutation({
    mutationFn: (body: { name?: string; status?: 'active' | 'closed' }) =>
      api('updateElement', { params: { elementId: element.id }, body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.elements(element.campaignId) }),
    onError: toast.fail,
  });
  const closed = element.status === 'closed';
  return (
    <li className="flex items-center gap-2">
      {element.kind === 'character' ? (
        <PortraitButton
          campaignId={element.campaignId}
          character={{ id: element.id, name: element.name, hint: element.notes }}
        />
      ) : null}
      <input
        aria-label={t('campaign.elements.rename', { name: element.name })}
        value={name}
        maxLength={200}
        onChange={(e) => {
          setName(e.target.value);
        }}
        onBlur={() => {
          if (name.trim() && name.trim() !== element.name) update.mutate({ name: name.trim() });
        }}
        className={`min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm hover:border-line focus:border-accent focus:outline-none ${closed ? 'text-muted line-through' : ''}`}
      />
      {closed ? <Badge>{t('campaign.elements.closed')}</Badge> : null}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          update.mutate({ status: closed ? 'active' : 'closed' });
        }}
      >
        {closed ? t('campaign.elements.reopen') : t('campaign.elements.close')}
      </Button>
    </li>
  );
}

function ElementsTab({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const elements = useQuery(elementsQuery(campaign.id));
  const [drafts, setDrafts] = useState<Record<ElementKind, string>>({
    thread: '',
    character: '',
    feature: '',
  });

  const create = useMutation({
    mutationFn: (kind: ElementKind) =>
      api('createElement', {
        params: { campaignId: campaign.id },
        body: { kind, name: drafts[kind].trim() },
      }),
    onSuccess: async (_, kind) => {
      setDrafts((d) => ({ ...d, [kind]: '' }));
      await queryClient.invalidateQueries({ queryKey: keys.elements(campaign.id) });
    },
    onError: toast.fail,
  });

  if (elements.isPending) return <Spinner label={t('app.loading')} />;
  if (!elements.data || isFinalError(elements.error)) return <QueryError error={elements.error} />;

  return (
    <div className="grid gap-4 md:grid-cols-3">
      {(['thread', 'character', 'feature'] as const).map((kind) => {
        const items = elements.data.elements.filter((e) => e.kind === kind);
        return (
          <section key={kind} className="gme-card flex flex-col gap-3 px-4 py-4">
            <h3 className="font-display text-lg font-semibold">{t(`campaign.elements.${kind}`)}</h3>
            {items.length === 0 ? (
              <p className="text-sm text-muted">{t('campaign.elements.empty')}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {items.map((element) => (
                  <ElementItem key={element.id} element={element} />
                ))}
              </ul>
            )}
            <form
              className="mt-auto flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (drafts[kind].trim()) create.mutate(kind);
              }}
            >
              <input
                aria-label={`${t('campaign.elements.name')} (${t(`campaign.elements.${kind}`)})`}
                value={drafts[kind]}
                maxLength={200}
                onChange={(e) => {
                  setDrafts((d) => ({ ...d, [kind]: e.target.value }));
                }}
                className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
              />
              <Button type="submit" size="sm" disabled={!drafts[kind].trim()}>
                {t('campaign.elements.add')}
              </Button>
            </form>
          </section>
        );
      })}
    </div>
  );
}

function RulesTab({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [settings, setSettings] = useState<RuleSettings>(campaign.ruleSettings);
  const [title, setTitle] = useState(campaign.title);
  const [system, setSystem] = useState(campaign.rpgSystem);
  const [deleting, setDeleting] = useState(false);

  const onSaved = (updated: Campaign) => {
    queryClient.setQueryData(keys.campaign(campaign.id), updated);
    void queryClient.invalidateQueries({ queryKey: keys.campaigns });
    toast.notify(t('app.saved'));
  };

  const update = useMutation({
    mutationFn: (body: ApiBody<'updateCampaign'>) =>
      api('updateCampaign', { params: { campaignId: campaign.id }, body }),
    onSuccess: onSaved,
    onError: toast.fail,
  });

  return (
    <div className="flex flex-col gap-6">
      <section className="gme-card flex flex-col gap-4 px-5 py-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('campaign.edit.title')}
            value={title}
            maxLength={120}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
          />
          <TextField
            label={t('campaign.edit.system')}
            value={system}
            maxLength={80}
            onChange={(e) => {
              setSystem(e.target.value);
            }}
          />
        </div>
        <h2 className="font-display text-xl font-semibold">{t('settingsEditor.title')}</h2>
        <RuleSettingsEditor value={settings} onChange={setSettings} />
        <Button
          variant="primary"
          className="self-start"
          disabled={update.isPending || !title.trim() || !system.trim()}
          onClick={() => {
            update.mutate({
              title: title.trim(),
              rpgSystem: system.trim(),
              ruleSettings: settings,
            });
          }}
        >
          {t('app.save')}
        </Button>
      </section>

      <section className="gme-card flex flex-col gap-3 border-danger/60 px-5 py-5">
        <h2 className="font-display text-xl font-semibold">{t('campaign.danger.title')}</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              update.mutate({ archived: campaign.archivedAt === null });
            }}
          >
            {campaign.archivedAt === null
              ? t('campaign.danger.archive')
              : t('campaign.danger.unarchive')}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setDeleting(true);
            }}
          >
            {t('campaign.danger.delete')}
          </Button>
        </div>
      </section>

      <DeleteCampaignDialog
        campaign={campaign}
        open={deleting}
        onClose={() => {
          setDeleting(false);
        }}
        onDeleted={() => navigate({ to: '/' })}
      />
    </div>
  );
}

export function CampaignPage() {
  const { t } = useTranslation();
  const locale = useLocale();
  const { campaignId } = route.useParams();
  const campaign = useQuery(campaignQuery(campaignId));
  useLiveCampaign(campaignId);
  const [tab, setTab] = useState<Tab>('adventures');

  if (campaign.isPending) return <Spinner label={t('app.loading')} />;
  if (!campaign.data || isFinalError(campaign.error))
    return <QueryError error={campaign.error} onRetry={() => void campaign.refetch()} />;
  const data = campaign.data;

  return (
    <>
      <PageTitle
        actions={
          data.ruleset === 'tor-strider' ? (
            <Link
              to="/campaigns/$campaignId/company"
              params={{ campaignId: data.id }}
              className="inline-flex items-center rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-accent-ink hover:brightness-110"
            >
              {t('tor.company.manage')}
            </Link>
          ) : null
        }
      >
        {data.title}
      </PageTitle>
      <p className="-mt-4 mb-6 flex flex-wrap gap-2 text-sm text-muted">
        <span>{data.rpgSystem}</span>·<span>{label('campaignKind', data.kind, locale)}</span>
        {data.genres.map((g) => (
          <Badge key={g}>{g}</Badge>
        ))}
        {data.role !== 'owner' ? (
          <Badge className="border-accent text-ink">
            {t('sharing.sharedBy', { name: data.ownerName })}
          </Badge>
        ) : null}
      </p>
      <Tabs
        label={t('campaign.tabs.label')}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'adventures', label: t('campaign.tabs.adventures') },
          { id: 'characters', label: t('campaign.tabs.characters') },
          { id: 'elements', label: t('campaign.tabs.elements') },
          { id: 'album', label: t('campaign.tabs.album') },
          { id: 'rules', label: t('campaign.tabs.rules') },
          {
            id: 'members',
            label:
              data.memberCount > 1
                ? `${t('sharing.tab')} (${String(data.memberCount)})`
                : t('sharing.tab'),
          },
        ]}
      />
      <div role="tabpanel" className="pt-6">
        {tab === 'adventures' ? <AdventuresTab campaign={data} /> : null}
        {tab === 'characters' ? (
          data.ruleset === 'tor-strider' ? (
            <TorHeroesNotice campaignId={data.id} />
          ) : (
            <CharactersTab campaign={data} />
          )
        ) : null}
        {tab === 'elements' ? <ElementsTab campaign={data} /> : null}
        {tab === 'album' ? <AlbumTab campaign={data} /> : null}
        {tab === 'rules' && data.role === 'owner' ? (
          <RulesTab key={data.updatedAt} campaign={data} />
        ) : null}
        {tab === 'rules' && data.role !== 'owner' ? (
          <p className="gme-card px-5 py-4 text-sm text-muted">
            {t('sharing.ownerOnly', { name: data.ownerName })}
          </p>
        ) : null}
        {tab === 'members' ? <MembersPanel campaign={data} /> : null}
      </div>
    </>
  );
}
