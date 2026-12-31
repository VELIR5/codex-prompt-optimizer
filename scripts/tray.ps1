# Desktop settings and pack management. Never pass draft text in command arguments.
$script:strings = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'strings.json')) | ConvertFrom-Json
$script:labels = if ([Globalization.CultureInfo]::CurrentUICulture.Name -like 'zh*') { $strings.zh } else { $strings.en }
$script:paused = $false
$script:teamCli = Join-Path $PSScriptRoot 'team.mjs'
$script:teamDir = Split-Path -Parent ([IO.Path]::GetFullPath($ConfigPath))

function Invoke-TeamAction([string[]]$Options) {
  $result = Invoke-NodeCli -Arguments (@($teamCli) + $Options + @('--dir', $teamDir, '--config', $ConfigPath))
  return ($result | ConvertFrom-Json)
}

function Set-LensDialogStyle($Window, $Primary, $Secondary) {
  $Window.Text = 'Prompt Lens   /   ' + $Window.Text
  if ($script:tray -and $script:tray.Icon) { $Window.Icon = $script:tray.Icon }
  if ([Windows.Forms.SystemInformation]::HighContrast) {
    $Window.BackColor = [Drawing.SystemColors]::Window
    $Window.ForeColor = [Drawing.SystemColors]::WindowText
    foreach ($child in $Window.Controls) {
      if ($child -is [Windows.Forms.TextBox]) { $child.BackColor = [Drawing.SystemColors]::Window }
    }
    return
  }
  $Window.ForeColor = [Drawing.Color]::FromArgb(32,34,56)
  foreach ($action in $Primary,$Secondary) {
    $action.FlatStyle = 'Flat'
    $action.Cursor = [Windows.Forms.Cursors]::Hand
    $action.FlatAppearance.BorderColor = [Drawing.Color]::FromArgb(214,216,230)
  }
  $Primary.FlatAppearance.BorderSize = 0
  $Primary.FlatAppearance.MouseOverBackColor = [Drawing.Color]::FromArgb(67,59,139)
  $Primary.Add_EnabledChanged({
    param($sender,$evt)
    $sender.BackColor = if ($sender.Enabled) { [Drawing.Color]::FromArgb(40,36,82) } else { [Drawing.Color]::FromArgb(227,229,238) }
  })
  $Primary.BackColor = if ($Primary.Enabled) { [Drawing.Color]::FromArgb(40,36,82) } else { [Drawing.Color]::FromArgb(227,229,238) }
  $Primary.ForeColor = [Drawing.Color]::White
  $Secondary.BackColor = [Drawing.Color]::White
}

function New-FieldDialog($slots) {
  $dialog = New-Object Windows.Forms.Form
  $dialog.Text = $labels.fields
  $dialog.Font = [Drawing.Font]::new('Segoe UI',10)
  $dialog.StartPosition = 'CenterScreen'
  $dialog.MinimizeBox = $false
  $dialog.AutoScaleDimensions = [Drawing.SizeF]::new(96,96)
  $dialog.AutoScaleMode = 'Dpi'
  $dialog.BackColor = [Drawing.Color]::White
  $flow = New-Object Windows.Forms.FlowLayoutPanel
  $flow.Dock = 'Fill'
  $flow.AutoScroll = $true
  $flow.FlowDirection = 'TopDown'
  $flow.WrapContents = $false
  $flow.Padding = [Windows.Forms.Padding]::new(12)
  $note = New-Object Windows.Forms.Label
  $note.Text = $labels.fieldHelp
  $note.Size = [Drawing.Size]::new(440,48)
  $flow.Controls.Add($note)
  $inputs = [Collections.Generic.Dictionary[string,object]]::new([StringComparer]::Ordinal)
  foreach ($slot in $slots) {
    if ($inputs.ContainsKey($slot.name)) { continue }
    $title = New-Object Windows.Forms.Label
    $title.Text = $slot.name
    $title.AutoSize = $true
    $title.UseMnemonic = $false
    $field = New-Object Windows.Forms.TextBox
    $field.Width = 440
    $field.MaxLength = 160
    $field.AccessibleName = $slot.name
    $inputs.Add($slot.name,$field)
    $flow.Controls.AddRange(@($title,$field))
  }
  $dialog.Tag = $inputs
  $dialog.ClientSize = [Drawing.Size]::new(510, [Math]::Min(580,160 + $inputs.Count * 65))
  $buttons = New-Object Windows.Forms.FlowLayoutPanel
  $buttons.Dock = 'Bottom'
  $buttons.Height = 54
  $buttons.FlowDirection = 'RightToLeft'
  $ok = New-Object Windows.Forms.Button
  $ok.Size = [Drawing.Size]::new(160,40)
  $ok.Text = $labels.apply
  $ok.Add_Click({
    param($sender,$evt)
    $owner = $sender.FindForm()
    foreach ($inputBox in $owner.Tag.Values) {
      if ([string]::IsNullOrWhiteSpace($inputBox.Text)) { [void]$inputBox.Focus(); return }
    }
    $owner.DialogResult = 'OK'
  })
  $cancel = New-Object Windows.Forms.Button
  $cancel.Text = $labels.close
  $cancel.Size = [Drawing.Size]::new(108,40)
  $cancel.DialogResult = 'Cancel'
  $buttons.Controls.AddRange(@($ok,$cancel))
  $dialog.Controls.AddRange(@($flow,$buttons))
  $dialog.AcceptButton = $ok
  $dialog.CancelButton = $cancel
  Set-LensDialogStyle $dialog $ok $cancel
  $dialog.Add_Shown({
    param($sender,$evt)
    $sender.Tag.Values | Select-Object -First 1 | ForEach-Object { [void]$_.Focus() }
  })
  return $dialog
}

function Expand-LensFields($result,$inputs) {
  $text = $result.text
  foreach ($slot in ($result.slots | Sort-Object offset -Descending)) {
    $value = $inputs[$slot.name].Text
    if ([string]::IsNullOrWhiteSpace($value) -or $value.Length -gt 160) { throw 'Missing value.' }
    $text = $text.Remove($slot.offset,$slot.length).Insert($slot.offset,$value)
  }
  return $text
}

function New-DraftPreview([string]$Draft) {
  $dialog = New-Object Windows.Forms.Form
  $dialog.Text = $labels.preview
  $dialog.StartPosition = 'CenterScreen'
  $dialog.Font = [Drawing.Font]::new('Segoe UI',10)
  $dialog.AutoScaleDimensions = [Drawing.SizeF]::new(96,96)
  $dialog.AutoScaleMode = 'Dpi'
  $dialog.ClientSize = [Drawing.Size]::new(660,440)
  $dialog.MinimumSize = [Drawing.Size]::new(440,320)
  $dialog.Padding = [Windows.Forms.Padding]::new(16)
  $dialog.BackColor = [Drawing.Color]::White
  $info = New-Object Windows.Forms.Label
  $info.Text = $labels.previewInfo
  $info.Height = 52
  $info.Dock = 'Top'
  $view = New-Object Windows.Forms.TextBox
  $view.AccessibleName = $labels.preview
  $view.Multiline = $true
  $view.ScrollBars = 'Vertical'
  $view.ReadOnly = $true
  $view.BackColor = [Drawing.Color]::FromArgb(247,248,253)
  $view.Dock = 'Fill'
  $view.MaxLength = 0
  $view.Text = $Draft -replace "\r?\n","`r`n"
  $view.Select(0,0)
  $actions = New-Object Windows.Forms.FlowLayoutPanel
  $actions.Dock = 'Bottom'
  $actions.FlowDirection = 'RightToLeft'
  $actions.Padding = [Windows.Forms.Padding]::new(0,10,0,0)
  $actions.Height = 58
  $apply = New-Object Windows.Forms.Button
  $apply.Text = $labels.apply
  $apply.DialogResult = 'OK'
  $apply.Size = [Drawing.Size]::new(165,38)
  $cancel = New-Object Windows.Forms.Button
  $cancel.Text = $labels.close
  $cancel.DialogResult = 'Cancel'
  $cancel.Size = [Drawing.Size]::new(110,38)
  $actions.Controls.AddRange(@($apply,$cancel))
  $dialog.CancelButton = $cancel
  $dialog.Controls.AddRange(@($view,$actions,$info))
  Set-LensDialogStyle $dialog $apply $cancel
  return $dialog
}

function New-PackReview($preview) {
  $dialog = New-Object Windows.Forms.Form
  $dialog.Text = $labels.review
  $dialog.StartPosition = 'CenterScreen'
  $dialog.ShowInTaskbar = $true
  $dialog.AutoScaleDimensions = [Drawing.SizeF]::new(96,96)
  $dialog.AutoScaleMode = 'Dpi'
  $dialog.Font = [Drawing.Font]::new('Segoe UI',10)
  $dialog.ClientSize = [Drawing.Size]::new(730,570)
  $dialog.MinimumSize = [Drawing.Size]::new(520,420)
  $dialog.Padding = [Windows.Forms.Padding]::new(16)
  $dialog.BackColor = [Drawing.Color]::White
  $heading = New-Object Windows.Forms.Label
  $heading.Dock = 'Top'
  $heading.Height = 76
  $heading.Text = $labels.notice
  if($preview.change -eq 'refresh') { $heading.Text = $labels.refresh }
  $heading.UseMnemonic = $false
  $body = New-Object Windows.Forms.TextBox
  $body.Multiline = $true
  $body.MaxLength = 1048576
  $body.ReadOnly = $true
  $body.ScrollBars = 'Vertical'
  $body.BackColor = [Drawing.Color]::White
  $body.Dock = 'Fill'
  $lines = @(
    "$($labels.previous)    $(if ($preview.before.id) { $preview.before.name } else { $labels.blank })  $($preview.before.version)"
    "$($labels.next)    $($preview.name)   [$($preview.id)]  $($preview.version)"
    "SHA-256   $($preview.sha256)"
  )
  foreach ($row in $preview.rows) {
    $kind = switch ($row.change) {
      'same' { $labels.sameItem }
      'changed' { $labels.changedItem }
      'added' { $labels.added }
      'removed' { $labels.removed }
    }
    $lines += @('', "-----  $kind  -----")
    if ($row.before -and $row.change -ne 'same') {
      $lines += @("$($labels.previous)   [$($row.before.id)] $($row.before.name)   $($row.before.nameEn)", $row.before.instruction, $row.before.instructionEn)
    }
    if ($row.after) {
      $lines += @("$($labels.next)   [$($row.after.id)] $($row.after.name)   $($row.after.nameEn)", $row.after.instruction, $row.after.instructionEn)
    }
  }
  $body.Text = (($lines | Where-Object { $null -ne $_ }) -join "`n") -replace "\r?\n", "`r`n"
  $body.SelectionLength = 0
  $body.SelectionStart = 0
  $confirm = New-Object Windows.Forms.CheckBox
  $confirm.Text = $labels.reviewed
  $confirm.Dock = 'Bottom'
  $confirm.Height = 48
  $actions = New-Object Windows.Forms.FlowLayoutPanel
  $actions.Dock = 'Bottom'
  $actions.FlowDirection = 'RightToLeft'
  $actions.Height = 50
  $import = New-Object Windows.Forms.Button
  $import.Text = $labels.install
  $import.Size = [Drawing.Size]::new(144,38)
  $import.DialogResult = 'OK'
  $import.Enabled = $false
  $confirm.Tag = $import
  $confirm.Add_CheckedChanged({ param($box,$evt) $box.Tag.Enabled = $box.Checked })
  $cancel = New-Object Windows.Forms.Button
  $cancel.Text = $labels.close
  $cancel.Size = [Drawing.Size]::new(112,38)
  $cancel.DialogResult = 'Cancel'
  $actions.Controls.AddRange(@($import,$cancel))
  $dialog.CancelButton = $cancel
  $dialog.Controls.AddRange(@($body,$confirm,$actions,$heading))
  Set-LensDialogStyle $dialog $import $cancel
  return $dialog
}

function Import-TeamPack([string]$Path) {
  try {
    $preview = Invoke-TeamAction @('preview',$Path)
    if ($preview.change -eq 'unchanged') { Show-Notice $labels.same; return }
    $dialog = New-PackReview $preview
    try {
      if ($dialog.ShowDialog() -ne 'OK') { return }
    } finally { $dialog.Dispose() }
    Invoke-TeamAction @('apply',$Path,'--sha256',$preview.sha256,'--revision',$preview.revision,'--replace') | Out-Null
    if ($preview.change -eq 'refresh') { Show-Notice $labels.refreshed }
    else { Show-Notice $labels.confirm }
  } catch { Show-Notice $labels.invalid 'Warning' }
}

function Set-TeamOption {
  param($sender,$evt)
  try {
    $value = $sender.Tag
    if ($value.Action -eq 'rollback') {
      $answer = [Windows.Forms.MessageBox]::Show($labels.restore, $labels.rollback, 'YesNo','Question','Button2')
      if ($answer -ne 'Yes') { return }
      Invoke-TeamAction @('rollback','--revision',$value.Revision) | Out-Null
      Show-Notice $labels.rollbackDone
    } else {
      Invoke-TeamAction @($value.Action,$value.Key,'--revision',$value.Revision) | Out-Null
      if ($value.Action -eq 'language') { Update-Labels | Out-Null }
    }
  } catch { Show-Notice $labels.failure 'Warning' }
}

function Add-TeamOption($list, $action, $key, $name, $revision, $selected) {
  $item = $list.Add([string]$name, $null, { param($sender,$evt) Set-TeamOption $sender $evt })
  $item.Tag = @{ Action=$action; Key=$key; Revision=$revision }
  $item.Checked = [bool]$selected
}

function Update-Labels {
  $status = Invoke-TeamAction @('status')
  $script:labels = $script:strings.($status.language)
  Set-TrayHint
  return $status
}

function Set-TrayHint {
  if (!$script:tray) { return }
  $hint = if ($script:paused) { $labels.pausedHint } else { $labels.previewHint }
  $script:tray.Text = 'Prompt Lens - ' + $hint
}

function Set-LensMenu($menu) {
  # Re-read after an external deployment. Never read or store any draft here.
  while ($menu.Items.Count) { $menu.Items[0].Dispose() }
  try {
    $status = Update-Labels
    $choices = $menu.Items.Add($labels.menu)
    Add-TeamOption $choices.DropDownItems 'select' 'default' $labels.personal $status.revision (!$status.current.selected)
    [void]$choices.DropDownItems.Add((New-Object Windows.Forms.ToolStripSeparator))
    $group = $null
    foreach ($template in $status.items) {
      if (!$group -and $template.id.StartsWith('team/')) {
        [void]$choices.DropDownItems.Add((New-Object Windows.Forms.ToolStripSeparator))
        $group = $choices.DropDownItems.Add("$($labels.team)   $($status.current.id)  v$($status.current.version)")
        $group.Enabled = $false
      }
      $title = $template.name.Replace('&','&&')
      Add-TeamOption $choices.DropDownItems 'select' $template.id $title $status.revision ($template.id -ceq $status.current.selected)
    }
    $language = $menu.Items.Add($labels.language)
    Add-TeamOption $language.DropDownItems 'language' 'default' $labels.defaults $status.revision (!$status.current.language)
    Add-TeamOption $language.DropDownItems 'language' 'en' 'English' $status.revision ($status.current.language -eq 'en')
    Add-TeamOption $language.DropDownItems 'language' 'zh' (-join [char[]]@(0x7B80,0x4F53,0x4E2D,0x6587)) $status.revision ($status.current.language -eq 'zh')
    [void]$menu.Items.Add((New-Object Windows.Forms.ToolStripSeparator))
    [void]$menu.Items.Add($labels.open, $null, {
      $file = New-Object Windows.Forms.OpenFileDialog
      $file.Filter = 'Prompt Lens (*.json)|*.json'
      $file.RestoreDirectory = $true
      try { if ($file.ShowDialog() -eq 'OK') { Import-TeamPack $file.FileName } }
      finally { $file.Dispose() }
    })
    $samples = $menu.Items.Add($labels.samples)
    [void]$samples.DropDownItems.Add('Engineering', $null, { Import-TeamPack (Join-Path $app 'packs/engineering.json') })
    [void]$samples.DropDownItems.Add('Service', $null, { Import-TeamPack (Join-Path $app 'packs/service.json') })
    if ($status.previous) {
      Add-TeamOption $menu.Items 'rollback' '' $labels.rollback $status.revision $false
    }
  } catch { Show-Notice $labels.failure 'Warning' }
  [void]$menu.Items.Add($labels.studio,$null,{
    try {
      $studio = Join-Path $app 'Prompt-Lens-Studio.html'
      if (!(Test-Path -LiteralPath $studio)) { $studio = Join-Path $app 'output/studio/Prompt-Lens-Studio.html' }
      Start-Process -FilePath $studio
    } catch { Show-Notice $labels.failure 'Warning' }
  })
  [void]$menu.Items.Add($labels.settings,$null,{ try { Initialize-Config; Start-Process notepad.exe -ArgumentList ('"' + $ConfigPath + '"') } catch { Show-Notice $labels.failure 'Error' } })
  [void]$menu.Items.Add($labels.log,$null,{ if (Test-Path -LiteralPath $logPath) { Start-Process notepad.exe -ArgumentList ('"' + $logPath + '"') } })
  [void]$menu.Items.Add((New-Object Windows.Forms.ToolStripSeparator))
  $pauseLabel = if ($script:paused) { $labels.resume } else { $labels.pause }
  [void]$menu.Items.Add($pauseLabel,$null,{ $script:paused = !$script:paused; Set-TrayHint })
  [void]$menu.Items.Add($labels.quit,$null,{ [Windows.Forms.Application]::ExitThread() })
}
