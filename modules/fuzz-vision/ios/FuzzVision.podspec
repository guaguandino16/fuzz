Pod::Spec.new do |s|
  s.name           = 'FuzzVision'
  s.version        = '1.0.0'
  s.summary        = 'Reconocimiento de instrumentos con Apple Vision'
  s.description    = 'Lee el texto impreso y clasifica el objeto de una foto, sin conexión.'
  s.author         = 'FUZZ'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = "**/*.{h,m,swift}"
end
