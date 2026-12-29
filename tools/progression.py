"""Refresh using python tools/progression.py <path to the 0.9.0 Forge checkout>."""
import base64, collections, json, re, subprocess, sys, zipfile
from pathlib import Path

mod = Path(sys.argv[1]).resolve()
main = mod/'src/main'
resources = main/'resources'
data = resources/'data'
assets = resources/'assets/luminancy'
java = main/'java/dev/luminancy'
version = re.search(r'^mod_version=(.*)', (mod/'gradle.properties').read_text(), re.M)[1].strip()
commit = subprocess.check_output(['git','-c','safe.directory='+mod.as_posix(),'-C',str(mod),'rev-parse','HEAD'], text=True).strip()
if version != '0.9.0':
    raise ValueError('Review Java rules, tags and extraction profiles before changing the supported version.')
def load(p):
    return json.loads(p.read_text(encoding='utf-8'))
def source(name):
    return (java/(name+'.java')).read_text(encoding='utf-8')
def constant(name, key):
    return int(re.search(r'\b'+key+r'\s*=\s*(\d+)',source(name))[1])

lang = load(assets/'lang/en_us.json')
items = {}
def title(path):
    return path.split(':')[-1].replace('_',' ').title()
def key(i):
    return i if ':' in i else 'luminancy:'+i
def entry(i, name=None, note=None, kind=None, icon=None):
    id = key(i)
    path = id.split(':')[1]
    label = lang.get('item.luminancy.'+path) or lang.get('block.luminancy.'+path) if id.startswith('luminancy:') else None
    v = items.setdefault(id,dict(id=id,name=label or title(path),routes=[]))
    for k,value in [('name',name),('note',note),('kind',kind),('icon',icon)]:
        if value: v[k]=value
    return v

def route(i,label,src,inputs={},keep={},out=1,note='',cost={},conditions=[],returns={}):
    r = dict(label=label,source=src,out=out,needs=[])
    if note:r['note']=note
    for role,parts in [('use',inputs),('keep',keep),('cost',cost),('condition',dict.fromkeys(conditions,1)),('return',returns)]:
        for item,count in parts.items():
            assert count>0
            r['needs'].append([entry(item)['id'],count,role])
    entry(i)['routes'].append(r)

def base(i,name,note,kind='Material',src='Minecraft 1.20.1 · survival'):
    entry(i,name,note,kind).update(base=True,source=src)
def mc(i):
    return 'minecraft:'+i

ranks = ['novice','apprentice','adept','expert','master']
colors = dict(zip('red orange yellow green cyan blue violet'.split(),'Impetus Ignis Lux Vita Nexus Spatium Essentia'.split()))
def wand(rank):
    return 'luminance_wand' if rank=='novice' else 'rank:wand_'+rank
def su(c):return 'spectra:'+c
def power(r):
    cost={'fluid:delivered':r['luminall']}
    if 'units' in r:cost[su(r['spectra'])]=r['units']
    else:cost.update({su(c):n for c,n in r['spectra'].items()})
    return cost
def ingredient(a):
    if a.get('type')=='luminancy:brewed_potion':
        base('input:brewed_potion','Any brewed potion','Regular, splash or lingering. Water and empty bottles do not qualify.','Material','WorkshopIngredient.java')
        return 'input:brewed_potion'
    if 'tag' in a:
        tag=a['tag']
        ns,path=tag.split(':')
        choices=load(data/ns/('tags/items/'+path+'.json'))['values']
        # The legacy uncolored fabric is a registry alias without a new survival recipe.
        choices=[i for i in choices if i!='luminancy:infused_fabric']
        if len(choices)==1:return choices[0]
        id='tag:'+path
        if id not in items:
            entry(id,'Any Infused Fabric','Choose one color per required piece.','Choice','white_infused_fabric')
            for choice in choices:
                route(id,title(choice),'#'+tag,{choice:1})
        return id
    if a.get('type') in ('luminancy:empty_spectra_reservoir','luminancy:empty_tank','luminancy:empty_vial','luminancy:uncharged_shard'):
        return key(dict(empty_spectra_reservoir='reservoir',empty_tank='tank',empty_vial='transference_vial',uncharged_shard='lumite_shard')[a['type'].split(':')[1]])
    assert a.get('type') in (None,'forge:nbt'),a
    return a['item']

def magic(p,r,src):
    rank=r['rank']
    if r['kind']=='upgrade':
        target=p.stem[5:]
        id=wand(target)
        entry(id,title(target)+' Wand','Upgrade the previous Wand in place. Stored Lumina and prepared spells carry over.','Rank','luminance_wand')
        route(id,'Wand Crafter',src,{**r['items'],wand(rank):1},{'wand_crafter':1},note=f"{r['ticks']} ticks. Start with a {title(rank)} Wand.",cost=power(r))
    else:
        assert r['kind']=='learn'
        spell=r['spell']
        name=lang['spell.luminancy.'+spell]
        learned='learn:'+spell
        entry(learned,'Learn '+name,'Requires a '+title(rank)+' or higher Wand. Guild members share learned spells.','Knowledge','librum')
        route(learned,'Wand Crafter',src,r['items'],{'wand_crafter':1,wand(rank):1},note=f"{r['ticks']} ticks. Learning and preparation are separate.",cost=power(r))
        cast='cast:'+spell
        entry(cast,'Cast '+name,'Prepare the learned spell at the Wand Crafter. Select it on the Wand and use it on a valid target.','Spell','luminance_wand')
        route(cast,'Cast with Wand',src,keep={learned:1,wand(rank):1,'wand_crafter':1},cost={'energy:lumina':r['lumina']},note=f"{title(rank)} or higher. Cooldown {r['cooldown']/20:g} s. Prepare once in a free slot. The station stays behind.")

recipe_dir=data/'luminancy/recipes'
recipes=sorted(recipe_dir.rglob('*.json'))
for p in recipes:
    src='recipes/'+p.relative_to(recipe_dir).as_posix()
    r=load(p)
    t=r['type'].split(':')[1]
    if t=='magic':
        magic(p,r,src)
        continue
    result=r['result']
    i=result if isinstance(result,str) else result['item']
    out=r.get('count',1) if isinstance(result,str) else result.get('count',1)
    keep={};cost={};note=''
    if t=='athanor':
        parts={ingredient(a['ingredient']):a['count'] for a in r['ingredients']}
        keep['athanor']=1
        cost=power(r)
        label='Athanor'
        note=f"{r['ticks']} ticks. Supply Luminall and a filled Transference Vial."
    elif t in ['stonecutting','smelting','blasting']:
        parts={ingredient(r['ingredient']):1}
        station=dict(stonecutting='stonecutter',smelting='furnace',blasting='blast_furnace')[t]
        keep[mc(station)]=1
        label=title(station)
        if t!='stonecutting':
            cost['energy:smelt']=1
            note=f"{r['cookingtime']} ticks."
    else:
        assert t in ('artisan','collector','oculus','centered_socket','crafting_shaped','crafting_shapeless'),t
        shape=r.get('pattern')
        raw=[r['key'][s] for row in shape for s in row if s!=' '] if shape else r['ingredients']
        parts=collections.Counter(ingredient(s) for s in raw)
        table=(len(shape)>2 or max(len(row.strip(' ')) for row in shape)>2 or
               len({j for row in shape for j,s in enumerate(row) if s!=' '})>2) if shape else len(raw)>4
        if t=='artisan':
            label="Artisan's Bench"
            keep['artisans_bench']=1
            cost=power(r)
        elif table or t in ['oculus','centered_socket']:
            label='Crafting table'
            keep[mc('crafting_table')]=1
        else:label='Inventory · 2×2'
        if not shape:note='Shapeless. Use any order.'
        if t=='centered_socket':note='Use the center column. The gear must be iron.'
        if t=='oculus':note='Keep the lens above the leather grip.'
        if key('transference_vial') in parts:note+=' Use empty vials.'
    route(i,label,src,parts,keep,out,note.strip(),cost)

# Java-only actions. Keep production, delivery and operation distinct.
base('lumite_shard','Lumite Shard','Mine Lumite with a stone pickaxe or better. Look near Y 16 in stone or Y −32 in deepslate. Keep these shards uncharged.','Raw material','LumiteShardItem.java · SpectraIngredient.raw')
base('world:plants','Nearby vegetation','Keep eligible vegetation near the Collector. Replant depleted sources.','Condition','LuminaHarvest.java')
base('world:signal','Strength 15 pulse','Trigger the Resonator or its Platform with a rising redstone signal of 15. Release between samples.','Condition','ExtractionCycles.java')
base('world:harvest','Natural harvest','Harvest natural logs, mature crops or eligible plants. Keep a Wand with room in the hotbar.','Condition','LuminaHarvest.java')
entry('fluid:luminall','Luminall','Generated near vegetation. An Infuser can draw directly within eight blocks.','mB')
route('fluid:luminall','Collect from plants','LuminaCollection.java',keep={'lumina_collector':1},conditions=['world:plants'])
entry('fluid:delivered','Delivered Luminall','Refill the bucket at 1,000 mB. Reuse it to supply machines. Unspent fluid stays in storage.','mB')
route('fluid:delivered','Bucket transfer','README · Getting started',{'fluid:luminall':1000},out=1000,returns={mc('bucket'):1})
route('fluid:delivered','Pipe network','README · Luminall',{'fluid:luminall':1},{'luminall_pipe':1},note='Connect compatible ports. Pipe length depends on placement.')
entry('luminall_bucket','Luminall Bucket','Fill an empty bucket from the Collector. Emptying the bucket returns it.','Container')
route('luminall_bucket','Fill bucket','README · Luminall',{mc('bucket'):1,'fluid:luminall':1000})
entry('energy:lumina','Lumina','One Lumina equals one mB of Luminall. Only Wands with free capacity collect orbs.','Lumina')
route('energy:lumina','Collect orbs','LuminaOrb.java',conditions=['world:harvest'],note='The selected Wand fills first, then other hotbar Wands. Orb yields vary.')
route('energy:lumina','Charge at Collector','LuminanceWandItem.java',{'fluid:luminall':1},note='Set a Wand on the Collector and retrieve it after charging.')
route('energy:lumina','Charge from Tank','LuminallTankBlock.java',{'fluid:delivered':1},{'tank':1},note='Use the Wand on a filled Tank.')
entry('action:charge','Charge a Wand','Choose natural orbs or direct charging. An empty Wand already works as a Wrench.','Action','luminance_wand')
route('action:charge','First charge','LuminaOrb.java · LuminanceWandItem.java',keep={'luminance_wand':1},cost={'energy:lumina':1})
entry('action:wrench','Wrench mode','Use the Wand to pack compatible devices. No charge or learned spell required.','Action','luminance_wand')
route('action:wrench','Use empty Wand','LuminanceWandItem.java',keep={'luminance_wand':1})
entry('action:scan','Scan a material','Hold Use for two seconds over a block, or aim into air with the sample in the other hand.','Discovery','oculus')
route('action:scan','Handheld scan','OculusScan.java',keep={'oculus':1})
route('action:scan','Mounted scan','OculusScan.java',keep={'action:hat_lens':1})
entry('action:analysis','Orrery analysis','Insert the Librum to measure a discovery. Cost depends on total SU. The example uses Oak Planks with 2 SU.','Research','librum')
route('action:analysis','Orrery · Oak Planks','Station.Analysis.quote',keep={'orrery':1,'librum':1,'action:scan':1,mc('oak_planks'):1},cost={'fluid:delivered':1},note='14 ticks. Default mB cost is 1 plus the integer part of √SU divided by 2. Removing the Librum pauses analysis.')

def infuse(result,raw,rule):
    cost=constant('LumiteShardItem','COST') if rule=='SHARD' else int(re.search(r'^  '+rule+r'\(.*?, (\d+)\)',source('PedestalInfusion'),re.M)[1])
    route(result,'Infuser · Collector','PedestalInfusion.'+rule,{raw:1},{'infusing_pedestal':1},cost={'fluid:luminall':cost},note='Place on a free corner within eight blocks of a supplied Collector. Up to four inputs at once.')
    route(result,'Infuser · Wand','Infuser.java · PedestalInfusion.'+rule,{raw:1},{'infusing_pedestal':1,'luminance_wand':1},cost={'energy:lumina':cost},note='Requires an existing charged Wand. Cannot fund its own first craft.')
for args in [('infused_lumite_shard','lumite_shard','SHARD'),('infused_steel_ingot','steel_ingot','STEEL'),('infused_glowstone_dust',mc('glowstone_dust'),'DUST'),('infused_glowstone',mc('glowstone'),'GLOWSTONE'),(mc('crying_obsidian'),mc('obsidian'),'OBSIDIAN')]:
    infuse(*args)
for dye in [i.split(':')[1][:-7] for i in items if i.endswith('_fabric') and 'infused' not in i]:
    infuse(dye+'_infused_fabric',dye+'_fabric','FABRIC')

entry('action:optics','Extraction setup','Mount a Resonator, a sample and a Spectra Collector on three Platforms. Insert the White Focal Lens. Align the clear beam with Simulate.','Setup','white_focal_lens')
route('action:optics','Direct beam','ExtractionCycles.java · OpticDevice.java',keep={'resonator':1,'platform':3,'white_focal_lens':1,'spectra_collector':1},conditions=['world:signal'],note='A successful pulse consumes one sample. Avoid crossing beams. Mirror routing is optional.')
entry('action:split','Separate a mixed beam','Put a Splitter on an extra Platform. Route its strongest component from the left output. A matching lens can isolate a different color.','Setup','blue_focal_lens')
# Include all four Platforms here so the Planner reserves the extra mount even when the direct route is shared.
route('action:split','Split beam','Optics.java',keep={'action:optics':1,'splitter':1,'platform':4})
entry('action:transfer','Spectra transfer','Draw from a Spectra Collector with an empty Reservoir. Place it and use an empty vial to draw up to 100 SU. Reuse both containers.','Transfer','transference_vial')
route('action:transfer','Fill a vial','OpticBlock.java · SpectraReservoirBlock.java',returns={'reservoir':1,'transference_vial':1})
with zipfile.ZipFile(main/'catalog/luminancy-spectra.zip') as z:
    profiles={}
    for typ in ['blocks','items']:
        for name in sorted(z.namelist()):
            if '/spectra/'+typ+'/minecraft/' in name and name.endswith('.json'):
                profiles[Path(name).stem]=(json.loads(z.read(name)),name)
for c,examples in zip(colors,[['flint','redstone'],['charcoal','coal'],['glowstone_dust','glowstone'],['oak_planks','hay_block'],['glass','packed_ice'],['ender_pearl','lapis_lazuli'],['experience_bottle','disc_fragment_5']]):
    entry(su(c),colors[c],title(c)+' Spectra. Use a pure beam and a matching or empty Collector. Drain the Collector between colors.','SU',c+'_focal_lens')
    for sample in examples:
        profile,src=profiles[sample]
        assert max(profile,key=profile.get)==c
        mixed=len(profile)>1
        setup='action:split' if mixed else 'action:optics'
        desc='Route the strongest output left. Other colors are discarded.' if mixed else 'Direct beam. No Splitter required.'
        route(su(c),'Extract '+title(sample),src+' · ExtractionCycles.java',{mc(sample):1},{setup:1},profile[c],desc+' One sample per 160 ticks.',{'fluid:delivered':constant('ExtractionCycles','EXTRACTION_COST_MB')})
# Vials service machine inputs. Ritual Reservoirs can draw directly from the Collector.
for v in list(items.values()):
    for r in v['routes']:
        if any(t[0].startswith('spectra:') for t in r['needs']):
            r['needs'].append(['action:transfer',1,'keep'])

for part,fabric,other,count,gold in [('hat',6,'platform_socket',1,1),('robes',9,'lumina_core',1,1),('leggings',6,mc('leather'),2,1),('boots',4,mc('leather'),2,0)]:
    costs={'tag:infused_fabric':fabric,other:count}
    if gold:costs[mc('gold_ingot')]=1
    route(part,'Vestments Bench','Garment.java',costs,{'vestments_bench':1},note='Use one color per garment region. Colors can differ across regions.')
route('action:hat_lens','Sneak and use Hat with Lens in offhand','VestmentItem.java',{'oculus_lens':1},{'hat':1})
entry('action:hat_lens','Hat with Oculus Lens',kind='Equipment',icon='hat_lens')
route('action:outfit','Equip four pieces','Rank.outfit',keep={i:1 for i in ['hat','robes','leggings','boots']})
entry('action:outfit','Full Vestments','The lowest piece sets the Alchemy rank.','Equipment','robes')
last='action:outfit'
for rank,thread in zip(ranks[1:],['infused','gilded','prismatic','celestial']):
    name='rank:outfit_'+rank
    entry(name,title(rank)+' Vestments','Upgrade pieces individually. Hat 3 thread and 1 Core, Robes 5 and 2, Leggings and Boots each 2 and 1.','Rank','robes')
    route(name,'Upgrade set','README · Thread for clothing',{thread+'_thread':12,'lumina_core':5},{last:1,'vestments_bench':1})
    last=name
entry('action:alchemy','Alchemy setup','Wear all four pieces and supply the table. No product recipes ship in this version.','Setup','robes')
route('action:alchemy','Equip at table','Station.java',keep={'alchemy_table':1,'action:outfit':1})
for rank in ranks:
    altar=('' if rank=='novice' else rank+'_')+'imbuement_altar'
    entry('altar:'+rank,title(rank)+' ritual structure','Build a 9×9 floor with Cornerstones in the corners. Center the Altar, surround it with eight Ring Foundations and add eight Pylons. Clear three blocks above the Altar and two above attachments.','Structure')
    route('altar:'+rank,'Form Altar','RitualAreas.java · Ritual.OFFSETS',keep={altar:1,'ring_foundation':8,'pylon':8,'ritual_platform':77,'ritual_cornerstone':4})
rankOf={a:rank.lower() for group,rank in re.findall(r'case ([A-Z_,]+) -> ([A-Z]+);',source('Rank')) for a in group.split(',')}
abilities=source('Imbuement')
families=re.findall(r'^    (PICKAXE|SHOVEL|AXE|HOE|SWORD)\(([A-Z_,]+)\)',abilities,re.M)
for ability,cat,payments in re.findall(r'^  ([A-Z_]+)\(.*?Industry.Catalyst.([A-Z_]+), (.*)$',abilities,re.M):
    id='imbue:'+ability.lower()
    rank=rankOf[ability]
    catalyst=cat.lower()+'_catalyst'
    tools=[title(k) for k,choices in families if ability in choices.split(',')]
    assert tools
    costs={su(c.lower()):int(n) for c,n in re.findall(r'new Cost\(([A-Z]+),(\d+)\)',payments)}
    entry(id,lang['imbuement.luminancy.'+ability.lower()],title(rank)+' or higher Altar and Wand. Apply to one of these tools — '+', '.join(tools)+'. Select the ability and use the Wand when the rings turn white.','Imbuement',catalyst)
    base('tool:'+ability.lower(),'Eligible tool · '+title(ability),', '.join(tools)+'. Choose one unimbued target for the base cost.','Condition','Imbuement.Family')
    route(id,'Imbuement ritual','Imbuement.java · Rank.required',{catalyst:1},{'altar:'+rank:1,wand(rank):1,'reservoir':len(costs)},cost=costs,conditions=['tool:'+ability.lower()],note='One filled Reservoir per color. First ability costs are shown. Pay 1.5× for the second and 2× thereafter.')
assert len(rankOf)==len([k for k in items if k.startswith('imbue:')])==19

# Keep separate fills. A partly used bucket in the Resonator cannot also fuel the Athanor.
for device,label in [('optics','Resonator'),('athanor','Athanor'),('bench',"Artisan's Bench"),('orrery','Orrery'),('caster','Wand Crafter'),('tank','Tank')]:
    local='fluid:'+device
    entry(local,label+' fuel','Fill the returned bucket again for a different machine. Only this machine keeps its remaining Luminall.','mB')['routes']=items['fluid:delivered']['routes']
for v in items.values():
    for r in v['routes']:
        for a in r['needs']:
            if a[0]=='fluid:delivered':
                a[0]='fluid:'+({'Athanor':'athanor',"Artisan's Bench":'bench','Wand Crafter':'caster','Charge from Tank':'tank'}.get(r['label'],'orrery' if r['label'].startswith('Orrery') else 'optics'))
del items['fluid:delivered']

base('energy:smelt','Furnace fuel','One smelt of fuel per result. One Coal or Charcoal fuels eight consecutive operations.','smelt')
sources=dict(quartz='Nether Quartz ore or Piglin bartering. Any source of Quartz works. A Nether visit is not a separate gate.',
    glass='Smelt Sand or Red Sand, or trade for Glass.',stone='Smelt Cobblestone or mine Stone with Silk Touch.',
    polished_diorite='Craft or stonecut Diorite.',polished_deepslate='Craft or stonecut Cobbled Deepslate.',
    polished_deepslate_slab='Use a stonecutter or craft six slabs from three Polished Deepslate.',
    diamond='Mine Diamond Ore with an iron pickaxe or better, or find loot.',coal='Mine Coal Ore with a pickaxe. The Athanor requires full Coal.',
    charcoal='Smelt logs or wood in a furnace. One piece gives 8 SU of pure Ignis.',
    iron_ingot='Smelt raw iron. Iron ore requires a stone pickaxe or better.',gold_ingot='Smelt raw gold or craft from nine nuggets.',
    gold_nugget='Break down a Gold Ingot or mine Nether Gold Ore.',iron_nugget='One Iron Ingot yields nine nuggets.',
    book='Craft from three Paper and one Leather, or retrieve from a bookshelf.',crafting_table='Craft from four planks of any wood.',
    leather='Cow drops or craft from four Rabbit Hides.',stick='Craft four from two planks.',
    crying_obsidian='Find at ruined portals or barter with Piglins. Infusion is another route.',
    glowstone='Collect with Silk Touch or combine four Glowstone Dust.',glowstone_dust='Break Glowstone or collect Witch drops.',
    glass_pane='Six Glass yield sixteen panes.',bucket='Craft from three Iron Ingots. Refill after use.',
    obsidian='Mine Obsidian with a diamond pickaxe or better.',ender_pearl='Endermen, bartering or cleric trade.',
    experience_bottle='Trade with a master Cleric or find loot.',disc_fragment_5='Loot Ancient City chests.',
    amethyst_shard='Mine a mature Amethyst Cluster.',echo_shard='Loot Ancient City chests.',
    nether_star='Defeat the Wither.',furnace='Craft from eight cobblestone, blackstone or cobbled deepslate.',
    blast_furnace='Craft with a Furnace, five Iron Ingots and three Smooth Stone.',
    stonecutter='Craft with one Iron Ingot and three Stone.',dark_oak_planks='Craft from dark oak wood or logs.',
    packed_ice='Harvest with Silk Touch or craft from nine Ice.',flint='Gravel drops or trade.',
    lapis_lazuli='Mine Lapis Ore with a stone pickaxe or better.',redstone='Mine Redstone Ore with an iron pickaxe or better.')
# Known vanilla supply options. Keep direct acquisition available for traded or looted materials.
base('input:log','Any log or wood','Use a log or wood block as the input for Charcoal.')
vanilla='Minecraft 1.20.1'
for result,material in [('glass',mc('sand')),('glass',mc('red_sand')),('charcoal','input:log'),('stone',mc('cobblestone')),('iron_ingot',mc('raw_iron')),('gold_ingot',mc('raw_gold'))]:
    route(mc(result),'Smelt '+title(material),vanilla+' · smelting',{material:1},{mc('furnace'):1},cost={'energy:smelt':1})
for result,material,count,out in [('glass_pane','glass',6,16),('bucket','iron_ingot',3,1),('polished_deepslate_slab','polished_deepslate',3,6)]:
    route(mc(result),'Crafting table',vanilla+' · crafting',{mc(material):count},{mc('crafting_table'):1},out)
for ingot,nugget in [('gold_ingot','gold_nugget'),('iron_ingot','iron_nugget')]:
    route(mc(nugget),'Inventory · 2×2',vanilla+' · crafting',{mc(ingot):1},out=9)
    route(mc(ingot),'Crafting table',vanilla+' · crafting',{mc(nugget):9},{mc('crafting_table'):1})
sources.update(raw_gold='Mine Gold Ore with an iron pickaxe or better.',raw_iron='Mine Iron Ore with a stone pickaxe or better.',sand='Collect Sand near water or in a desert.',red_sand='Collect Red Sand in the badlands.',cobblestone='Mine Stone with a pickaxe without Silk Touch.')
# Prefer a regular furnace when both routes have the same depth.
items[key('steel_ingot')]['routes'].sort(key=lambda r:r['label']!='Furnace')
for i in list(items):
    if not i.startswith('minecraft:'):continue
    path=i.split(':')[1]
    name={'quartz':'Nether Quartz','experience_bottle':"Bottle o’ Enchanting",'disc_fragment_5':'Disc Fragment 5','tnt':'TNT'}.get(path,title(path))
    base(i,name,sources.get(path,'Obtain '+name+' in vanilla survival. Mark access when you can supply the required amount.'))
for id,name,desc in [
 ('infusing_pedestal','Infuser','Build with a Diamond, Iron Ingots and polished stone. No Quartz or Collector goes into the recipe. Supply energy separately for infusion.'),
 ('reservoir','Empty Reservoir','Five Binding Glass require three batches. Start with 12 Glass and 6 Nether Quartz. One Binding Glass remains. Even 1 SU disqualifies this container.'),
 ('binding_glass','Binding Glass','Two Nether Quartz and four Glass make two Binding Glass.'),
 ('lumina_collector','Lumina Collector','The empty Reservoir needs Binding Glass, so Quartz is required. Supply vegetation to run it. The Diamond goes into the separate Infuser.'),
 ('luminance_wand','Luminance Wand','From scratch, use 8 raw shards. Spend 2 on the Collector, 1 on the Empty Core and infuse 5 for 250 mB. A Librum costs a separate ninth shard. The empty Wand works as a Wrench. No Steel, Wand Crafter or spell required.'),
 ('librum','Librum','Combine a Book and an uncharged shard. Crafting unlocks the personal shortcut. The Guide is optional for the first Wand.'),
 ('tank','Empty Luminall Tank','Use an empty Tank in workstation recipes. A Spectra Tank cannot substitute.'),
 ('transference_vial','Transference Vial','Transfer up to 100 SU of a single color. Use empty vials in crafting grids.'),
 ('steel_ingot','Steel Ingot','Five Reservoirs go into the machines. Use a separate reusable Reservoir and vial for transfer. Four Charcoal extractions give 32 Ignis for 400 mB. Fill the bucket separately for the Resonator and Athanor. No Tank or Pipe required.'),
 ('wand_crafter','Wand Crafter','Build at the Artisan’s Bench using an empty Luminall Tank. Supply the finished station separately to learn spells and upgrade Wands.'),
 ('artisans_bench',"Artisan’s Bench",'Use the crafting table first. Special recipes at the Bench use Luminall and the indicated Spectra in a vial.'),
 ('orrery','Orrery','Build at the Artisan’s Bench. Use a Librum and Luminall to analyze discoveries.'),
 ('spectra_collector','Spectra Collector','Accepts one pure color at a time. Use an empty Reservoir to draw stored Spectra.'),
 ('resonator','Resonator','The machine is built empty. Install a White Focal Lens, supply Luminall and align with a sample to run it.'),
 ('athanor','Athanor','Use two empty Reservoirs to craft the machine. Fill separately with Luminall and one color of Spectra.')]:
    entry(id,name,desc)
# Copy only small icons from this mod. No game assets or remote URLs.
images={}
for i,v in items.items():
    path=i.split(':')[1]
    if not v.get('base') and not v['routes']:raise ValueError('Unmodeled input '+i)
    if 'icon' not in v and i.startswith('luminancy:'):v['icon']=path
    if 'icon' in v:
        file=assets/('textures/item/'+v['icon']+'.png')
        if file.is_file() and file.stat().st_size<20000:
            images[v['icon']]='data:image/png;base64,'+base64.b64encode(file.read_bytes()).decode()
        else:del v['icon']
    v.setdefault('kind','Station' if path in ['wand_crafter','alchemy_table','infusing_pedestal','lumina_collector','athanor','resonator','spectra_collector','orrery','artisans_bench','vestments_bench','splitter','mirror','platform'] else 'Craft')
out=dict(version=version,commit=commit,recipeCount=len(recipes),items=sorted(items.values(),key=lambda v:v['id']),images=images)
Path('public/progression-data.json').write_text(json.dumps(out,ensure_ascii=True,separators=(',',':'))+'\n',encoding='utf8')
print(version,commit,len(recipes),'recipes',len(items),'entries',sum(len(i['routes']) for i in items.values()),'routes')
