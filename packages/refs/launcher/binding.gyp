{
  "targets": [{
    "target_name": "orca",
    "type": "executable",
    "win_delay_load_hook": "false",
    "sources": ["orca.cc"],
    "msvs_settings": { "VCLinkerTool": { "SubSystem": 1 }, "VCCLCompilerTool": { "ExceptionHandling": 1 } }
  }]
}
