// Local HTML and hosted builds share the same presentation resources. IDs and stored game data use canonical values.
(function(NL){
    'use strict';
    const preference='number-left.language.v1';
    let language='en';
    try{if(localStorage.getItem(preference)==='zh-CN')language='zh-CN';}catch{}
    const dictionary=new Map(Object.entries(NL.zh).map(([key,value])=>[key.toLowerCase(),value]));
    const [givenNames,surnames]=NL.zhNames;
    const fullName=new RegExp('\\b('+Object.keys(givenNames).join('|')+') ('+Object.keys(surnames).join('|')+')\\b','g');
    const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    const phrases=[...dictionary.keys()].sort((a,b)=>b.length-a.length).map(escape);
    const pattern=new RegExp('(?<![a-z])(?:'+phrases.join('|')+')(?![a-z])','gi');
    function translate(value){
        if(language==='en'||typeof value!=='string'||!/[a-z]/i.test(value))return value;
        const source=value.trim().replace(/\s+/g,' ');
        const exact=Object.hasOwn(NL.zh,source) ? NL.zh[source] : dictionary.get(source.toLowerCase());
        if(exact)return value.replace(value.trim(),exact);
        return source.replace(fullName,(_,first,last)=>givenNames[first]+'·'+surnames[last]).replace(pattern,key=>dictionary.get(key.toLowerCase())).replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,'$1');
    }
    const textSources=new WeakMap(),attributeSources=new WeakMap();
    const attributes=['title','alt','aria-label','placeholder','label'];
    function display(node,attribute){
        let state, source;
        const current=attribute?node.getAttribute(attribute):node.data;
        if(!current)return;
        if(attribute){
            state=attributeSources.get(node)||{};
            source=state[attribute];
        }else source=textSources.get(node);
        const original=source?.display===current?source.original:current;
        const result=translate(original);
        const record={original,display:result};
        if(attribute){state[attribute]=record;attributeSources.set(node,state);}
        else textSources.set(node,record);
        if(current!==result){
            if(attribute)node.setAttribute(attribute,result);else node.data=result;
        }
    }
    function scan(node){
        if(node.nodeType===3){if(node.parentElement && !node.parentElement.closest('script,style,#language-switch,#dialogue-panel'))display(node);return;}
        if(node.nodeType!==1 || node.matches('script,style,#language-switch,#dialogue-panel'))return;
        if(node.tagName==='OPTION' && !node.hasAttribute('value'))node.value=node.textContent;
        for(const key of attributes)if(node.hasAttribute(key))display(node,key);
        for(const child of node.childNodes)scan(child);
    }
    function refresh(toggle){
        document.documentElement.lang=language;
        document.title=translate('The Number Left · Version 2.4');
        toggle.dataset.selected=language;
        for(const button of toggle.querySelectorAll('button'))
            button.setAttribute('aria-pressed',String(button.dataset.locale===language));
        scan(document.body);
    }
    NL.bindLocalization=function(game){
        const toggle=game.ui['language-switch'];
        toggle.onclick=event=>{
            const locale=event.target.closest('button')?.dataset.locale;
            if(!locale||locale===language||game.scene!=='title'||game.panel)return;
            language=locale;
            try{localStorage.setItem(preference,language);}catch{}
            refresh(toggle);
        };
        refresh(toggle);
        new MutationObserver(records=>{
            for(const record of records){
                if(record.type==='attributes')display(record.target,record.attributeName);
                else if(record.type==='characterData')scan(record.target);
                else for(const node of record.addedNodes)scan(node);
            }
        }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attributes});
    };
    NL.t=translate;
    NL.drawLabel=(ctx,text,...position)=>ctx.fillText(translate(text),...position);
})(globalThis.NumberLeft);
