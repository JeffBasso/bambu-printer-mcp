; HEADER_BLOCK_START
; total layer number: 160
; HEADER_BLOCK_END
; CONFIG_BLOCK_START
; nozzle_temperature = 250
; nozzle_temperature_initial_layer = 245
; CONFIG_BLOCK_END
; EXECUTABLE_BLOCK_START
M190 S70 ; set bed temperature and wait for it to be reached
G28
M970 Q1 A10 B10 C130 K0
G29 ;Home
G1 X10.1 Y20 Z0.28 F5000.0 ;Move to start position
M109 S205;
G1 X10.1 Y200.0 Z0.28 F1500.0 E15 ;Draw the first line
G1 X10.4 Y20 Z0.28 F1500.0 E30 ;Draw the second line
G1 X110 Y110 Z2.0 F3000 ;Move Z Axis up
; MACHINE_START_GCODE_END
; CHANGE_LAYER
; layer num/total_layer_count: 1/160
G1 X119.321 Y7.507 E.4 F1800
M104 M S250 ; set nozzle temperature
M620 S255
T255
M621 S255
