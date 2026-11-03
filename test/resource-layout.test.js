'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {convert}=require('../lib/direct'),{defaultRoot}=require('../lib/source');
for(const spec of [
 {name:'default image',tag:'FileData',type:'ImageViewObjectData',source:'Default/ImageFile.png',origin:'Default',current:'default/ImageFile.png',legacy:'resources/studio-default/Default/ImageFile.png'},
 {name:'default font',tag:'FontResource',type:'TextObjectData',source:'Default/common.ttf',origin:'Default',current:'default/common.ttf',legacy:'resources/studio-default/Default/common.ttf'},
 {name:'project TTF',tag:'FontResource',type:'TextObjectData',source:'common.ttf',current:'fonts/common.ttf',legacy:'resources/project/common.ttf'},
 {name:'nested project OTF',tag:'FontResource',type:'TextObjectData',source:'typeface/title.otf',current:'fonts/typeface/title.otf',legacy:'resources/project/typeface/title.otf'},
])test(spec.name+' uses the short path and preserves assets and Prefab identities across legacy relocation and reimport',t=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'studio-resource-layout-'));
 t.after(()=>{assert.ok(path.resolve(base).startsWith(path.resolve(os.tmpdir())+path.sep+'studio-resource-layout-'));fs.rmSync(base,{recursive:true,force:true});});
 const source=path.join(base,'source/cocosstudio'),output=path.join(base,'creator/assets/studio');fs.mkdirSync(source,{recursive:true});
 const ccs=path.join(base,'source/demo.ccs');
 fs.writeFileSync(ccs,'<Solution><PropertyGroup Name="demo"/><RootFolder><Project Name="A.csd" Type="Layer"/></RootFolder></Solution>');
 fs.writeFileSync(path.join(source,'A.csd'),`<GameFile><ObjectData ctype="${spec.type}" LabelText="example"><${spec.tag} Type="${spec.origin||'Normal'}" Path="${spec.source}"/></ObjectData></GameFile>`);
 if(!spec.origin){const file=path.join(source,spec.source);fs.mkdirSync(path.dirname(file),{recursive:true});fs.copyFileSync(path.join(defaultRoot,'common.ttf'),file);}
 const run=()=>convert({ccs,output}),first=run(),current=path.join(output,spec.current),legacy=path.join(output,spec.legacy);
 assert.ok(fs.existsSync(current));assert.equal(fs.existsSync(path.join(output,'resources')),false);
 const bytes=fs.readFileSync(current),meta=fs.readFileSync(current+'.meta');
 const prefab=fs.readFileSync(first.prefabs[0].file),firstReport=fs.readFileSync(first.reportPath);
 fs.mkdirSync(path.dirname(legacy),{recursive:true});fs.renameSync(current,legacy);fs.renameSync(current+'.meta',legacy+'.meta');
 const old=run();assert.equal(old.createdResources,0);assert.equal(old.prefabs[0].uuid,first.prefabs[0].uuid);assert.equal(fs.existsSync(current),false);
 fs.renameSync(legacy,current);fs.renameSync(legacy+'.meta',current+'.meta');
 for(let dir=path.dirname(legacy);dir!==output&&!fs.readdirSync(dir).length;dir=path.dirname(dir))fs.rmdirSync(dir);
 for(let repeat=0;repeat<2;repeat++){
  const result=run();assert.equal(result.createdResources,0);assert.equal(result.prefabs[0].uuid,first.prefabs[0].uuid);
  assert.ok(result.resources.every(item=>item.reused));assert.equal(fs.existsSync(path.join(output,'resources')),false);
  assert.deepEqual(fs.readFileSync(current),bytes);assert.deepEqual(fs.readFileSync(current+'.meta'),meta);
  assert.deepEqual(fs.readFileSync(first.prefabs[0].file),prefab);assert.deepEqual(fs.readFileSync(first.reportPath),firstReport);
 }
});
