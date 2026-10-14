param([string]$Entrada,[string]$Saida,[string]$Modelo,[string]$Dados,[switch]$Converter)
$ErrorActionPreference='Stop'
if($Modelo){
 Add-Type -AssemblyName System.IO.Compression
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 Copy-Item -LiteralPath $Modelo -Destination $Saida
 $j=Get-Content -LiteralPath $Dados -Raw -Encoding utf8 | ConvertFrom-Json
 $zip=[IO.Compression.ZipFile]::Open($Saida,[IO.Compression.ZipArchiveMode]::Update)
 try{
 $e=$zip.GetEntry('word/document.xml');$reader=[IO.StreamReader]::new($e.Open());$xml=[xml]$reader.ReadToEnd();$reader.Dispose()
 $ns=[Xml.XmlNamespaceManager]::new($xml.NameTable);$uri='http://schemas.openxmlformats.org/wordprocessingml/2006/main';$ns.AddNamespace('w',$uri)
 function Texto($p,[string]$valor){
 if(!$valor){$numbering=$p.SelectSingleNode('w:pPr/w:numPr',$ns);if($numbering){[void]$numbering.ParentNode.RemoveChild($numbering)}}
 $ts=@($p.SelectNodes('.//w:t',$ns));$antigo=($ts|ForEach-Object{$_.InnerText}) -join '';if($antigo -ceq $valor){return}
 if($ts.Count -eq 0){$run=$xml.CreateElement('w','r',$uri);$t=$xml.CreateElement('w','t',$uri);$t.InnerText=$valor;[void]$run.AppendChild($t);[void]$p.AppendChild($run);return}
 $ini=0;while($ini -lt $antigo.Length -and $ini -lt $valor.Length -and $antigo[$ini] -ceq $valor[$ini]){$ini++};$fim=0;while($fim -lt ($antigo.Length-$ini) -and $fim -lt ($valor.Length-$ini) -and $antigo[$antigo.Length-1-$fim] -ceq $valor[$valor.Length-1-$fim]){$fim++}
 $pos=0;$inserido=$false;foreach($t in $ts){$text=$t.InnerText;$end=$pos+$text.Length;if($end -ge $ini -and $pos -le ($antigo.Length-$fim)){$antes=$text.Substring(0,[Math]::Max(0,[Math]::Min($text.Length,$ini-$pos)));$offset=[Math]::Max(0,($antigo.Length-$fim)-$pos);$depois=if($offset -lt $text.Length){$text.Substring($offset)}else{''};$novo=if(!$inserido){$valor.Substring($ini,$valor.Length-$ini-$fim)}else{''};$t.InnerText=$antes+$novo+$depois;$inserido=$true};$pos=$end}
 }
 $paras=@($xml.SelectNodes('//w:body/w:p',$ns));foreach($v in $j.substituicoes.PSObject.Properties){Texto $paras[[int]$v.Name] ([string]$v.Value)}
 Texto $paras[[int]$j.dataIndice] ([string]$j.local)
 Texto $paras[0] ([string]$j.titulo)
 # Aplica os destaques sem herdar negrito de um campo substituído do modelo.
 function Propriedade($node,[string]$name,[string]$value){
  $pr=$node.SelectSingleNode('w:pPr',$ns)
  if(!$pr){$pr=$xml.CreateElement('w','pPr',$uri);[void]$node.PrependChild($pr)}
  $prop=$pr.SelectSingleNode('w:'+$name,$ns)
  if(!$prop){$prop=$xml.CreateElement('w',$name,$uri);[void]$pr.AppendChild($prop)}
  $prop.SetAttribute('val',$uri,$value)|Out-Null
 }
 function Formatar($p){
  $text=($p.SelectNodes('.//w:t',$ns)|ForEach-Object{$_.InnerText}) -join ''
  if(!$text){return}
  $heading=$text -match '^(CONTRATO|CL[ÁA]USULA)\b'
  if($heading){Propriedade $p 'jc' 'center';Propriedade $p 'keepNext' '1'}
  $qualification=$text -match '^([IVX]+\s*[–-]\s*(LOCADOR|LOCADORA|LOCAT|FIADOR)|IMÓVEL:)' -or ($j.semAdministradora -and @($j.nomes | Where-Object{$text.StartsWith($_)}).Count -gt 0)
  $address=$text.StartsWith('Endereço do Imóvel:')
  $rent=$text.StartsWith('Como aluguel mensal')
  $term=$text.StartsWith('A presente locação terá')
  $admin=$text.TrimStart().StartsWith('Representados por sua administradora:')
  if($admin){
   Texto $p $text.TrimStart();$text=$text.TrimStart()
   foreach($n in @($p.SelectNodes('w:pPr/w:ind|w:r/w:tab',$ns))){[void]$n.ParentNode.RemoveChild($n)}
  }
  $spans=[Collections.Generic.List[object]]::new()
  $patterns=@('\b(?:LOCADOR(?:A|ES|AS)?|LOCAT[ÁA]RI[OA]S?|FIADOR(?:A|ES|AS)?|VENDEDOR(?:A|ES|AS)?|COMPRADOR(?:A|ES|AS)?)\b','e acumulados no período anual do \(IGPM ou IGP ou IPC, etc\.\)')
  if($qualification){$patterns+='^[IVX]+\s*[–-]';foreach($name in $j.nomes){if($name){$patterns+=[regex]::Escape([string]$name)}}}
  if($rent){$patterns+='no dia \d+ de todo mês mediante [^,]+';$patterns+='R\$\s*[\d.,]+(?:\s*\([^)]*\))?';$patterns+='(?:já incluso|não incluso) o condomínio(?:, no valor de R\$\s*[\d.,]+)?(?:\s*\([^)]*\))?';$patterns+='Água (?:não )?inclusa e gás (?:não )?incluso'}
  if($term){$patterns+='\d+\s*\([^)]*\)\s*meses';$patterns+='\d{2}/\d{2}/\d{4}(?:\s*\([^)]*\))?'}
  # Valores, datas e durações calculados permanecem inteiramente em negrito.
  $patterns+='R\$\s*[\d.,]+(?:\s*\([^)]*\))?'
  $patterns+='\d{2}/\d{2}/\d{4}(?:\s*\([^)]*\))?'
  $patterns+='\d+\s*\([^)]*\)\s*(?:meses|mês|dias|dia)\b'
  if($j.modeloBase){foreach($m in [regex]::Matches($text,'\[[^\]]+\]')){[void]$spans.Add(@{start=$m.Index;end=$m.Index+$m.Length;kind='campo'});[void]$spans.Add(@{start=$m.Index;end=$m.Index+$m.Length;kind='bold'})}}
  foreach($pattern in $patterns){foreach($m in [regex]::Matches($text,$pattern,[Text.RegularExpressions.RegexOptions]::IgnoreCase)){[void]$spans.Add(@{start=$m.Index;end=$m.Index+$m.Length;kind='bold'})}}
  if($address){[void]$spans.Add(@{start=0;end='Endereço do Imóvel:'.Length;kind='label'});$start=$text.IndexOf([string]$j.enderecoImovel);if($j.enderecoImovel -and $start -ge 0){[void]$spans.Add(@{start=$start;end=$start+$j.enderecoImovel.Length;kind='address'});[void]$spans.Add(@{start=$start;end=$start+$j.enderecoImovel.Length;kind='bold'})}}
  if($heading){[void]$spans.Add(@{start=0;end=$text.Length;kind='bold'})}
  $offset=0
  foreach($run in @($p.SelectNodes('w:r[w:t]',$ns))){
   foreach($child in @($run.ChildNodes)){
   if($child.LocalName -eq 'rPr'){continue}
   if($child.LocalName -ne 't'){
    $other=$run.CloneNode($false);$originalPr=$run.SelectSingleNode('w:rPr',$ns);if($originalPr){[void]$other.AppendChild($originalPr.CloneNode($true))};[void]$other.AppendChild($child.CloneNode($true));[void]$p.InsertBefore($other,$run);continue
   }
   $value=$child.InnerText
   $end=$offset+$value.Length;$cuts=@($offset,$end)
   foreach($span in $spans){if($span.start -gt $offset -and $span.start -lt $end){$cuts+=$span.start};if($span.end -gt $offset -and $span.end -lt $end){$cuts+=$span.end}}
   $cuts=@($cuts|Sort-Object -Unique)
   for($i=0;$i -lt $cuts.Count-1;$i++){
    $part=$run.CloneNode($false);$originalPr=$run.SelectSingleNode('w:rPr',$ns);if($originalPr){[void]$part.AppendChild($originalPr.CloneNode($true))}
    $pr=$part.SelectSingleNode('w:rPr',$ns);if(!$pr){$pr=$xml.CreateElement('w','rPr',$uri);[void]$part.PrependChild($pr)}
    $active=@($spans|Where-Object{$_.start -le $cuts[$i] -and $_.end -ge $cuts[$i+1]})
    if($qualification -or $address -or $rent -or $term -or $heading -or $active.Count){
     foreach($b in @($pr.SelectNodes('w:b|w:bCs',$ns))){[void]$pr.RemoveChild($b)}
     foreach($name in @('b','bCs')){$b=$xml.CreateElement('w',$name,$uri);$b.SetAttribute('val',$uri,([int](@($active|Where-Object{$_.kind -eq 'bold'}).Count -gt 0)).ToString())|Out-Null;[void]$pr.AppendChild($b)}
    }
    if($j.modeloBase){
     foreach($color in @($pr.SelectNodes('w:color',$ns))){[void]$pr.RemoveChild($color)}
     $color=$xml.CreateElement('w','color',$uri);$valueColor=if(@($active|Where-Object{$_.kind -eq 'campo'}).Count){'FF0000'}else{'000000'};$color.SetAttribute('val',$uri,$valueColor)|Out-Null;[void]$pr.AppendChild($color)
    }
    if($address){
     foreach($n in @($pr.SelectNodes('w:i|w:iCs|w:u',$ns))){[void]$pr.RemoveChild($n)}
     $isLabel=@($active|Where-Object{$_.kind -eq 'label'}).Count -gt 0
     $isAddress=@($active|Where-Object{$_.kind -eq 'address'}).Count -gt 0
     foreach($name in @('i','iCs','u')){$n=$xml.CreateElement('w',$name,$uri);$val=if($name -eq 'u'){if($isAddress){'single'}else{'none'}}elseif($isLabel){'1'}else{'0'};$n.SetAttribute('val',$uri,$val)|Out-Null;[void]$pr.AppendChild($n)}
    }
    $t=$xml.CreateElement('w','t',$uri);$space=$xml.CreateAttribute('xml','space','http://www.w3.org/XML/1998/namespace');$space.Value='preserve';[void]$t.Attributes.Append($space);$t.InnerText=$value.Substring($cuts[$i]-$offset,$cuts[$i+1]-$cuts[$i]);[void]$part.AppendChild($t);[void]$p.InsertBefore($part,$run)
   }
   $offset=$end
   }
   [void]$p.RemoveChild($run)
  }
 }
 # Remove quebras de seção forçadas, preservando cabeçalhos e margens.
 foreach($section in @($xml.SelectNodes('//w:body//w:sectPr',$ns))){
  $type=$section.SelectSingleNode('w:type',$ns);if(!$type){$type=$xml.CreateElement('w','type',$uri);[void]$section.AppendChild($type)};$type.SetAttribute('val',$uri,'continuous')|Out-Null
  $number=$section.SelectSingleNode('w:pgNumType',$ns);if($number){$number.RemoveAttribute('start',$uri)}
 }
 foreach($p in $paras){
  foreach($b in @($p.SelectNodes('.//w:br[@w:type="page"]|.//w:lastRenderedPageBreak',$ns))){[void]$b.ParentNode.RemoveChild($b)}
  $text=($p.SelectNodes('.//w:t',$ns)|ForEach-Object{$_.InnerText}) -join ''
  if($text){
   Propriedade $p 'pageBreakBefore' '0';Propriedade $p 'keepNext' '0';Propriedade $p 'keepLines' '0'
   $pr=$p.SelectSingleNode('w:pPr',$ns);$spacing=$pr.SelectSingleNode('w:spacing',$ns)
   if(!$spacing){$spacing=$xml.CreateElement('w','spacing',$uri);[void]$pr.AppendChild($spacing)}
   $spacing.SetAttribute('before',$uri,'0')|Out-Null;$spacing.SetAttribute('after',$uri,'120')|Out-Null
   if($text -match '^CL[ÁA]USULA'){$spacing.SetAttribute('before',$uri,'160')|Out-Null}
   Formatar $p
  }
 }
 for($i=1;$i -lt [int]$j.dataIndice;$i++){
  $p=$paras[$i];$text=($p.SelectNodes('.//w:t',$ns)|ForEach-Object{$_.InnerText}) -join ''
  if(!$text -and !$p.SelectSingleNode('.//w:drawing|.//w:pict|w:pPr/w:sectPr',$ns) -and $p.ParentNode){[void]$p.ParentNode.RemoveChild($p)}
 }
 foreach($v in $j.substituicoes.PSObject.Properties){if([string]$v.Value -eq ''){$p=$paras[[int]$v.Name];if($p.ParentNode){[void]$p.ParentNode.RemoveChild($p)}}}
 $body=$xml.SelectSingleNode('//w:body',$ns);$tables=@($body.SelectNodes('w:tbl',$ns));$tpl=$tables[0].CloneNode($true);$rows=@($tpl.SelectNodes('w:tr',$ns));$pairRows=@($rows[-2].CloneNode($true),$rows[-1].CloneNode($true))
 # Mantém a assinatura da administradora no primeiro bloco do modelo.
 foreach($t in $tables){[void]$body.RemoveChild($t)}
 $anchor=$paras[[int]$j.dataIndice];$admin=$tpl.CloneNode($true);$adminRows=@($admin.SelectNodes('w:tr',$ns));for($i=$adminRows.Count-1;$i -ge 2;$i--){[void]$admin.RemoveChild($adminRows[$i])};if(!$j.semAdministradora){[void]$body.InsertAfter($admin,$anchor);$anchor=$admin}
 foreach($pair in $j.pares){$table=$tpl.CloneNode($true);foreach($row in @($table.SelectNodes('w:tr',$ns))){[void]$table.RemoveChild($row)};foreach($row in $pairRows){[void]$table.AppendChild($row.CloneNode($true))};$tableRows=@($table.SelectNodes('w:tr',$ns));$cells=@($tableRows[1].SelectNodes('w:tc',$ns));foreach($idx in @(0,2)){$person=if($idx -eq 0){@($pair)[0]}elseif(@($pair).Count -gt 1){@($pair)[1]}else{$null};$ps=@($cells[$idx].SelectNodes('w:p',$ns));foreach($pn in $ps){Texto $pn ''};if($person){Texto $ps[0] ($person.nome+' ('+$person.papel+')');if($ps.Count -gt 1){Texto $ps[1] ([string]$person.documento)}}else{foreach($n in @($tableRows[0].SelectNodes('w:tc',$ns)[2].SelectNodes('.//w:pict',$ns))){[void]$n.ParentNode.RemoveChild($n)}}};[void]$body.InsertAfter($table,$anchor);$anchor=$table}
 foreach($table in @($body.SelectNodes('w:tbl',$ns))){foreach($row in @($table.SelectNodes('w:tr',$ns))){$pr=$row.SelectSingleNode('w:trPr',$ns);if(!$pr){$pr=$xml.CreateElement('w','trPr',$uri);[void]$row.PrependChild($pr)};$cant=$pr.SelectSingleNode('w:cantSplit',$ns);if(!$cant){$cant=$xml.CreateElement('w','cantSplit',$uri);[void]$pr.AppendChild($cant)};$cant.SetAttribute('val',$uri,'1')|Out-Null};foreach($p in @($table.SelectNodes('w:tr[1]//w:p',$ns))){$pr=$p.SelectSingleNode('w:pPr',$ns);if(!$pr){$pr=$xml.CreateElement('w','pPr',$uri);[void]$p.PrependChild($pr)};$keep=$xml.CreateElement('w','keepNext',$uri);$keep.SetAttribute('val',$uri,'1')|Out-Null;[void]$pr.AppendChild($keep)}}
 # As réguas VML de largura automática extrapolam a célula no Word. Mantém a linha cinza dentro de cada assinatura.
 foreach($table in @($body.SelectNodes('w:tbl',$ns))){foreach($p in @($table.SelectNodes('.//w:p[w:r/w:pict]',$ns))){foreach($pict in @($p.SelectNodes('w:r/w:pict',$ns))){[void]$pict.ParentNode.RemoveChild($pict)};$pr=$p.SelectSingleNode('w:pPr',$ns);if(!$pr){$pr=$xml.CreateElement('w','pPr',$uri);[void]$p.PrependChild($pr)};$borders=$xml.CreateElement('w','pBdr',$uri);$bottom=$xml.CreateElement('w','bottom',$uri);$bottom.SetAttribute('val',$uri,'single')|Out-Null;$bottom.SetAttribute('sz',$uri,'12')|Out-Null;$bottom.SetAttribute('color',$uri,'A0A0A0')|Out-Null;[void]$borders.AppendChild($bottom);[void]$pr.AppendChild($borders)}}
 # A legenda e as assinaturas antigas ficam substituídas pelos blocos preenchidos.
 if(!$j.semAdministradora){
  foreach($p in @($admin.SelectNodes('w:tr[1]//w:p',$ns))){
   $pr=$p.SelectSingleNode('w:pPr',$ns);$spacing=$pr.SelectSingleNode('w:spacing',$ns)
   if(!$spacing){$spacing=$xml.CreateElement('w','spacing',$uri);[void]$pr.AppendChild($spacing)}
   $spacing.SetAttribute('before',$uri,'720')|Out-Null
  }
 }
 foreach($p in @($body.SelectNodes('w:tbl//w:p',$ns))){
  $text=($p.SelectNodes('.//w:t',$ns)|ForEach-Object{$_.InnerText}) -join ''
  if($text.StartsWith('CPF:')){
   foreach($run in @($p.SelectNodes('w:r[w:t]',$ns))){
    $pr=$run.SelectSingleNode('w:rPr',$ns);if(!$pr){$pr=$xml.CreateElement('w','rPr',$uri);[void]$run.PrependChild($pr)}
    foreach($n in @($pr.SelectNodes('w:b|w:bCs',$ns))){[void]$pr.RemoveChild($n)}
    $b=$xml.CreateElement('w','b',$uri);$b.SetAttribute('val',$uri,'1')|Out-Null;[void]$pr.AppendChild($b)
   }
  }
 }
 for($i=[int]$j.dataIndice+1;$i -lt $paras.Count;$i++){if($paras[$i].ParentNode -eq $body){[void]$body.RemoveChild($paras[$i])}}
 if($j.adicionais){$p=$paras[64].CloneNode($true);Texto $p ([string]$j.adicionais);[void]$body.InsertBefore($p,$paras[[int]$j.dataIndice])}
 # Régua do texto: início em 0,25 cm e final em 18,75 cm.
# A área útil de 19,05 cm permite as mesmas posições nos tamanhos de papel existentes.
foreach($section in @($body.SelectNodes('.//w:sectPr',$ns))){
 $size=$section.SelectSingleNode('w:pgSz',$ns);$margins=$section.SelectSingleNode('w:pgMar',$ns)
 if($size -and $margins){$width=[int]$size.GetAttribute('w',$uri);$margin=[int][Math]::Round(($width-10800)/2);if($margin -gt 0){$margins.SetAttribute('left',$uri,[string]$margin)|Out-Null;$margins.SetAttribute('right',$uri,[string]$margin)|Out-Null}}
}
foreach($p in @($body.SelectNodes('.//w:p',$ns))){
 $text=($p.SelectNodes('.//w:t',$ns)|ForEach-Object{$_.InnerText}) -join ''
 $pr=$p.SelectSingleNode('w:pPr',$ns);if(!$pr){$pr=$xml.CreateElement('w','pPr',$uri);[void]$p.PrependChild($pr)}
 $spacing=$pr.SelectSingleNode('w:spacing',$ns);if(!$spacing){$spacing=$xml.CreateElement('w','spacing',$uri);[void]$pr.AppendChild($spacing)}
 $spacing.SetAttribute('line',$uri,'276')|Out-Null;$spacing.SetAttribute('lineRule',$uri,'auto')|Out-Null
 foreach($attr in @('beforeLines','afterLines','beforeAutospacing','afterAutospacing')){$spacing.RemoveAttribute($attr,$uri)}
 if($p.ParentNode -ne $body){continue}
 $ind=$pr.SelectSingleNode('w:ind',$ns);if(!$ind){$ind=$xml.CreateElement('w','ind',$uri);[void]$pr.AppendChild($ind)}
 foreach($attr in @('hanging','leftChars','rightChars','firstLineChars','hangingChars','start','end')){$ind.RemoveAttribute($attr,$uri)}
 $ind.SetAttribute('left',$uri,'142')|Out-Null;$ind.SetAttribute('right',$uri,'170')|Out-Null;$ind.SetAttribute('firstLine',$uri,'0')|Out-Null
 if($text.TrimStart() -match '^(CONTRATO|CL[ÁA]USULA)\b'){
  Texto $p $text.Trim();foreach($tab in @($p.SelectNodes('.//w:tab',$ns))){[void]$tab.ParentNode.RemoveChild($tab)}
  Propriedade $p 'jc' 'center';Propriedade $p 'keepNext' '1'
  $gapBefore=if($text.TrimStart() -match '^CL[ÁA]USULA\b'){'300'}else{'0'}
  $spacing.SetAttribute('before',$uri,$gapBefore)|Out-Null
  $gap=if($text.TrimStart() -match '^(CONTRATO|CL[ÁA]USULA PRIMEIRA)\b'){'600'}else{'300'}
  $spacing.SetAttribute('after',$uri,$gap)|Out-Null
  # Remove quebras de linha herdadas para o espaço ser controlado pelo parágrafo.
  foreach($br in @($p.SelectNodes('.//w:br',$ns))){[void]$br.ParentNode.RemoveChild($br)}
 }
}
 if($j.modeloBase){foreach($p in @($body.SelectNodes('w:tbl//w:p',$ns))){Formatar $p}}
 $e.Delete();$entry=$zip.CreateEntry('word/document.xml');$writer=[IO.StreamWriter]::new($entry.Open(),[Text.UTF8Encoding]::new($false));$writer.Write($xml.OuterXml);$writer.Dispose()
 }finally{$zip.Dispose()}
}
if($Converter){$word=$null;$doc=$null;try{$word=New-Object -ComObject Word.Application;$word.Visible=$false;$word.DisplayAlerts=0;$word.AutomationSecurity=3;$word.Options.UpdateLinksAtOpen=$false;$word.Options.UpdateFieldsAtPrint=$false;$word.Options.UpdateLinksAtPrint=$false;$doc=$word.Documents.Open($Entrada,$false,$true,$false);$doc.Repaginate();$doc.ExportAsFixedFormat($Saida,17)}finally{if($doc){$doc.Close(0);[void][Runtime.InteropServices.Marshal]::ReleaseComObject($doc)};if($word){$word.Quit();[void][Runtime.InteropServices.Marshal]::ReleaseComObject($word)}}}
