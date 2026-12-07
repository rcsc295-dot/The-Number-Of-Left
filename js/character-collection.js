// Character types have their own journal; instances and ending records belong to the run.
(function (NL) {
    'use strict';
    const key = 'number-left.characters.v1';
    const body = 'assets/SVG/characters/person.svg';
    const visitors = {blue:'Scarfed Walker', orange:'Quick Walker', green:'Resting Visitor', purple:'Shy Visitor'};
    function registry(c) {
        return [
            {id:'ordinary', name:'Ordinary Person', art:body},
            {id:'passing', name:'Passing Stranger', art:body, description:'Some people only pass through your life once.'},
            ...NL.restoredVisitors,
            ...NL.SPECIAL_CHARACTERS.map(template=>({id:template.key, name:visitors[template.key], template})),
            ...NL.FAMILY_CHARACTERS.map(t=>({id:t.key, name:t.familyRole, svg:t.svgAsset, description:NL.FAMILY_INTRODUCTIONS[t.familyRole]})),
            {id:'affection', name:'Affection Person', art:'assets/SVG/characters/affection-npc.svg'},
            ...Array.from(NL.FAMILY_LETTERS,letter=>({id:'letter-'+letter, name:'Letter '+letter, letter})),
            {id:'keeper', name:'The Keeper', art:'assets/SVG/keeper/keeper.svg'},
            ...c.CYCLE_PALETTES.map((p,i)=>({id:'memory-'+p.name.toLowerCase(),name:NL.memories[i][0],memory:i,description:NL.memories[i][2]}))
        ];
    }
    function read() {
        try {
            const ids=JSON.parse(localStorage.getItem(key));
            return new Set(Array.isArray(ids)?ids.filter(id=>typeof id==='string'):[]);
        } catch {return new Set();}
    }
    function portrait(entry, known) {
        if(known && entry.letter){
            const mark=document.createElement('b');mark.className='collection-letter';mark.textContent=entry.letter;return mark;
        }
        if(known && entry.template){
            // These four visitors are drawn by the original park renderer, including their accessories.
            const canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;
            const c=NL.CONFIG, data=new NL.CharacterData('portrait',entry.template,()=>.5,c);
            data.visualStage=4;
            const view=new NL.CharacterView(data,0,0,()=>.5,c), ctx=canvas.getContext('2d');
            ctx.translate(50,88);ctx.scale(2.6,2.6);NL.drawCharacter(ctx,view,c,true,null);return canvas;
        }
        if(known && entry.memory!==undefined){
            const frame=NL.memoryPoses[entry.memory],canvas=document.createElement('canvas');
            canvas.width=frame.width;canvas.height=frame.height;
            canvas.getContext('2d').drawImage(frame,0,0);return canvas;
        }
        const img=document.createElement('img');img.alt='';
        if(known && entry.svg)img.src=NL.npcPortrait(entry.svg);
        else img.src=known?entry.art:body;
        return img;
    }
    class CharacterCollection {
        constructor(game) {
            this.game=game;
            this.entries=registry(game.c);
            this.types=new Map(this.entries.map(e=>[e.id,e]));
            this.found=read();this.toastTime=0;
            addEventListener('storage',e=>{
                if(e.key!==key && e.key!==null)return;
                this.found=read();if(game.scene==='collection')this.render();
            });
        }
        save() {
            try {localStorage.setItem(key,JSON.stringify([...this.found]));} catch { /* Keep discoveries in this session. */ }
        }
        unlock(ids,notify=false) {
            if(ids.every(id=>this.found.has(id)||!this.types.has(id)))return;
            for(const id of read())this.found.add(id);
            for(const id of ids)if(this.types.has(id))this.found.add(id);
            this.save();
            if(notify)this.toastTime=2.4;
        }
        encounter(view) {
            const d=view.data;
            const id=d.kind==='letter'?'letter-'+d.letter:d.briefEncounter?'passing':d.specialType||'ordinary';
            if(!this.found.has(id)&&NL.visibleWorldFigure(this.game.world,view))this.unlock([id],true);
        }
        tick(dt) {
            const g=this.game, visible=g.scene==='world' && !g.panel && !g.frozen && (!g.keeperStory||g.keeperStory.phase==='battle');
            g.ui['character-toast'].hidden=!visible || this.toastTime<=0;
            if(visible && !g.dialogue.line)this.toastTime=Math.max(0,this.toastTime-dt);
        }
        render() {
            const u=this.game.ui, cards=[];
            let count=0;
            for(const entry of this.entries){
                const known=this.found.has(entry.id);
                if(known)count++;
                const card=document.createElement('li'), name=document.createElement('strong'), status=document.createElement('small');
                card.className=known?'known':'unknown';name.textContent=known?entry.name:'?';status.textContent=known?'Discovered':'Undiscovered';
                card.append(portrait(entry,known),name,status);
                if(known&&entry.description){const desc=document.createElement('p');desc.textContent=entry.description;card.append(desc);}
                cards.push(card);
            }
            u['character-total'].textContent='Collected: '+count+'/'+this.entries.length;
            u['character-grid'].replaceChildren(...cards);
        }
        bind() {
            const g=this.game,u=g.ui;
            const select=u['collection-type'];
            for(const entry of this.entries)select.add(new Option(entry.name,entry.id));
            u['open-collection'].onclick=()=>{g.scene='collection';this.render();g.syncUI();u['collection-title'].focus();};
            u['collection-home'].onclick=()=>{g.scene='title';g.syncUI();u['open-collection'].focus();};
            u['collection-tools'].onclick=event=>{
                const action=event.target.closest('[data-collection]')?.dataset.collection;
                if(!action)return;
                const id=select.value;
                if(action==='spawn'){g.dev.run('collection-spawn');return;}
                if(action==='reset'){
                    if(!confirm(NL.t('Reset all Character Collection discoveries?')))return;
                    this.found.clear();this.toastTime=0;this.save();
                } else this.unlock(action==='all'?this.entries.map(e=>e.id):[id]);
                g.dev.message='Character Collection: '+this.entries.filter(e=>this.found.has(e.id)).length+'/'+this.entries.length+' discovered.';
                g.syncUI();
            };
        }
        spawn(dev,w,id) {
            const e=this.types.get(id);
            if(NL.visitorTypes.has(id))throw new RangeError('This visitor enters after genuine Re-Creation.');
            if(e.template||id==='ordinary')dev.spawnStranger(w,e.template);
            else if(e.svg||id==='affection')dev.showSpecial(w,e.svg?e.name:null);
            else if(id==='passing'){
                w.recurrence.nextBriefAt=w.time;w.recurrence.update(0,0);
            } else if(e.letter){
                if(w.completedEndings.has('family'))throw new RangeError('Reset the test world to meet the letters again.');
                // Use the real isolated test progression to introduce the requested letter.
                const index=NL.FAMILY_LETTERS.indexOf(e.letter);
                while(w.family.letters.length<=index){
                    const last=w.family.letters.at(-1);
                    if(last&&!last.activated){
                        const view=w.views.get(last.id);
                        const position={x:w.player.x,y:w.player.y};
                        try {
                            Object.assign(w.player,{x:view.x,y:view.y});
                            while(!last.activated){
                                w.cooldowns.give=0;w.player.heldEncounters++;
                                if(!NL.giveEncounter(w,view))throw new RangeError('Letter unavailable.');
                            }
                        } finally {Object.assign(w.player,position);}
                    }
                    if(!w.family.spawnNext())throw new RangeError('No open place for the letter.');
                }
                dev.selectedId=w.family.letters[index].id;
            } else {
                const index=w.c.CYCLE_PALETTES.findIndex(p=>'memory-'+p.name.toLowerCase()===id);
                new NL.KeeperStory(this.game, 'interactive', id === 'keeper' ? 'opening' : 'battle', {
                    stage: Math.max(0,index), rewards: [], collectionEncounter: id
                });
                if(id==='keeper'){this.game.panel=null;this.game.syncUI();}
            }
        }
    }
    NL.CharacterCollection=CharacterCollection;
})(globalThis.NumberLeft);
