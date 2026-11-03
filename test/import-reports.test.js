'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {convert}=require('../lib/direct');
const {reportDirectory,createReport,resolveReportPath}=require('../lib/import-reports');
function fixture(t,body){
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'studio-import-logs-'));
 t.after(()=>{assert.ok(path.resolve(base).startsWith(path.resolve(os.tmpdir())+path.sep+'studio-import-logs-'));fs.rmSync(base,{recursive:true,force:true});});
 const source=path.join(base,'source/cocosstudio');fs.mkdirSync(source,{recursive:true});
 const ccs=path.join(base,'source/demo.ccs');fs.writeFileSync(ccs,'<Solution><PropertyGroup Name="demo"/><RootFolder><Project Name="A.csd" Type="Layer"/></RootFolder></Solution>');
 fs.writeFileSync(path.join(source,'A.csd'),body||'<GameFile><ObjectData Name="root" ctype="GameLayerObjectData"/></GameFile>');
 return {base,ccs};
}
function snapshot(folder,result={}){for(const entry of fs.readdirSync(folder,{withFileTypes:true})){const file=path.join(folder,entry.name);if(entry.isDirectory())snapshot(file,result);else result[file]=fs.readFileSync(file).toString('base64');}return result;}
test('asset imports append external reports while duplicate imports leave every game asset byte unchanged',t=>{
 const f=fixture(t),output=path.join(f.base,'creator/assets/UI/Studio'),run=()=>convert({ccs:f.ccs,output});
 const first=run(),before=snapshot(output),original=fs.readFileSync(first.reportPath),second=run();
 assert.equal(path.dirname(first.reportPath),path.join(f.base,'creator/import-logs/cocos-studio/UI/Studio'));
 assert.equal(JSON.parse(original).assetRoot,output);assert.notEqual(second.reportPath,first.reportPath);
 assert.equal(second.createdResources,0);assert.equal(second.prefabs[0].uuid,first.prefabs[0].uuid);
 assert.deepEqual(snapshot(output),before);assert.deepEqual(fs.readFileSync(first.reportPath),original);
 assert.equal(fs.existsSync(first.reportPath+'.meta'),false);assert.equal(fs.readdirSync(reportDirectory(output)).length,2);
 assert.equal(Object.keys(before).some(file=>file.includes('studio-import-report')),false);
});
test('new Creator projects keep reports outside their assets, and arbitrary asset folders use a sibling log directory',t=>{
 const f=fixture(t),output=path.join(f.base,'new-project'),created=convert({ccs:f.ccs,output,project:true});
 assert.equal(path.dirname(created.reportPath),path.join(output,'import-logs/cocos-studio/studio'));
 assert.equal(created.assetRoot,path.join(output,'assets/studio'));assert.equal(fs.existsSync(path.join(output,'studio-import-report.json')),false);
 const generic=path.join(f.base,'loose-assets'),result=convert({ccs:f.ccs,output:generic});
 assert.equal(path.dirname(result.reportPath),generic+'.import-logs');
 assert.ok(!result.reportPath.startsWith(generic+path.sep));
});
test('failed conversions retain a unique external failure report on every attempt',t=>{
 const f=fixture(t,'<GameFile><ObjectData ctype="ProjectNodeObjectData"><FileData Path="A.csd"/></ObjectData></GameFile>'),output=path.join(f.base,'creator/assets/studio'),paths=[];
 for(let i=0;i<2;i++)assert.throws(()=>convert({ccs:f.ccs,output}),error=>{
  assert.ok(error.reportPath.startsWith(reportDirectory(output)+path.sep));paths.push(error.reportPath);
  const report=JSON.parse(fs.readFileSync(error.reportPath));assert.equal(report.phase,'failed');assert.ok(report.error.includes('循环'));return true;
 });
 assert.notEqual(paths[0],paths[1]);assert.equal(fs.readdirSync(output).length,0);
});
test('legacy paths resolve after relocation and orphaned meta names never get overwritten',t=>{
 const f=fixture(t),output=path.join(f.base,'creator/assets/studio'),directory=reportDirectory(output);
 fs.mkdirSync(directory,{recursive:true});const meta=path.join(directory,'studio-import-report.json.meta');fs.writeFileSync(meta,'historical meta');
 const file=createReport(output,{phase:'complete'});assert.notEqual(path.basename(file),'studio-import-report.json');assert.equal(fs.readFileSync(meta,'utf8'),'historical meta');
 const old=path.join(output,path.basename(file));assert.equal(resolveReportPath(old),file);
 fs.mkdirSync(output,{recursive:true});fs.writeFileSync(old,'legacy evidence');assert.equal(resolveReportPath(old),old);assert.equal(fs.readFileSync(old,'utf8'),'legacy evidence');
 const outside=path.join(f.base,'non-assets/studio-import-report.json');assert.equal(resolveReportPath(outside),outside);
});
test('log directory links cannot redirect a report outside the chosen project',t=>{
 const f=fixture(t),outside=path.join(f.base,'outside'),project=path.join(f.base,'creator');fs.mkdirSync(outside);fs.mkdirSync(project);
 fs.symlinkSync(outside,path.join(project,'import-logs'),'junction');
 assert.throws(()=>createReport(path.join(project,'assets/studio'),{}),/符号链接/);assert.equal(fs.readdirSync(outside).length,0);
});
