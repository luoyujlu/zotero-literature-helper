const legacy=['ScienceDirect','ACS','Wiley','Nature','Springer','RSC','MDPI'].map(id=>({id,subject:'综合 / 自然科学',mode:'自动识别正文链接',validation:id==='ScienceDirect'?'此前单篇实测成功；批量仍需验证':'本地检查通过；待真实网站实测'}));
const list=[...legacy,...PlatformRegistry];
document.getElementById('count').textContent=`共 ${list.length} 个平台分组；其中 ${list.filter(p=>p.mode==='手动下载后补录').length} 个需手动下载后补录。`;
for(const p of list){const tr=document.createElement('tr');for(const value of [p.id,p.subject,p.mode]){const td=document.createElement('td');td.textContent=value;tr.append(td);}document.getElementById('catalog').append(tr);}
