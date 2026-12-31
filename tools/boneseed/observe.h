// Each completed observation consists of a source line and three values.
// No edits to the state, parameters or actuator targets.
static double observations[128][4];
static int visits = 0;
static void observe(int line, double a, double b, double c) {
  if (visits >= 128) __builtin_trap();
  double *row = observations[visits++];
  row[0] = line; row[1] = a; row[2] = b; row[3] = c;
}
__attribute__((export_name("observations")))
double *get_values(void) {return observations[0];}
__attribute__((export_name("visits")))
int get_count(void) {return visits;}
__attribute__((export_name("clear")))
void clear_count(void) {visits = 0;}
